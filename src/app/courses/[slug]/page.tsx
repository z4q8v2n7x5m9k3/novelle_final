import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import type { ReactNode } from "react";
import Navigation from "@/components/Navigation";
import Footer from "@/components/Footer";
import CourseWhatsAppButton from "@/components/course/CourseWhatsAppButton";
import { CourseAccordion } from "@/components/course/CourseAccordion";
import { CourseCard, WhatsAppIcon } from "@/components/course/CourseCard";
import {
  getCourseBySlug,
  getCourseOptions,
  getPublishedCourses,
  resolveSlugRedirect,
  type PublicCourseDetail,
} from "@/lib/data/public";
import { getCoursePreview } from "@/lib/data/preview";
import { htmlToText, sanitizeHtml } from "@/lib/sanitize";
import {
  courseCanonicalUrl,
  coursePageJsonLd,
  coursePath,
  courseSeoDescription,
  courseSeoTitle,
  serializeJsonLd,
} from "@/lib/seo/course";
import { siteUrl } from "@/lib/seo/post";
import { dubaiToday, formatBatchRange, nextBatch } from "@/lib/courses/batches";
import { enquiryHref } from "@/lib/courses/preselect";
import { relatedCourses } from "@/lib/courses/related";
import { toCardData } from "@/lib/courses/card";
import { SLUG_PATTERN } from "@/lib/validation/common";
import "@/styles/article-content.css";
import "@/styles/course-page.css";

/**
 * Course page (C-01..C-08, C-13, S-07). One template for every course, in the site's own design.
 * Published courses only (anon read, RLS); drafts are 404 unless staff preview is on. A renamed
 * slug redirects permanently (308) to the current one. ISR 60 s, revalidated on every course write.
 */
export const revalidate = 60;

type Props = { params: Promise<{ slug: string }> };

const DEFAULT_OG_IMAGE = "/og-novelle-academy.png";
const WA_BASE_URL = "https://wa.me/971507629543";

async function loadCourse(
  slug: string,
): Promise<{ course: PublicCourseDetail; preview: boolean } | null> {
  if (!SLUG_PATTERN.test(slug)) return null;
  const preview = await getCoursePreview(slug);
  if (preview) return { course: preview, preview: true };
  const course = await getCourseBySlug(slug);
  return course ? { course, preview: false } : null;
}

export async function generateStaticParams() {
  try {
    return (await getCourseOptions()).map((c) => ({ slug: c.slug }));
  } catch {
    return []; // Database unreachable at build time: pages render on first request instead.
  }
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const found = await loadCourse(slug);
  if (!found)
    return {
      title: "Course not found",
      robots: { index: false, follow: true },
    };
  const { course, preview } = found;
  const source = { ...course, overview_text: htmlToText(course.overview_html) };
  const title = courseSeoTitle(source);
  const description = courseSeoDescription(source);
  const image =
    course.og_image_url || course.hero_image_url || DEFAULT_OG_IMAGE;
  const imageAlt = course.og_image_url ? title : course.hero_image_alt || title;
  return {
    // courses/layout.tsx sets a plain string title, which stops the root template: add the brand here.
    title: { absolute: `${title} | Al Novelle` },
    description,
    alternates: { canonical: courseCanonicalUrl(source) },
    robots: preview
      ? { index: false, follow: false }
      : {
          index: course.robots_index !== false,
          follow: course.robots_follow !== false,
        },
    openGraph: {
      type: "website",
      title,
      description,
      url: `${siteUrl()}${coursePath(course.slug)}`,
      siteName: "Al Novelle",
      locale: "en_AE",
      images: [{ url: image, alt: imageAlt }],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [image],
    },
  };
}

const ICONS: Record<string, ReactNode> = {
  duration: <path d="M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20ZM12 6v6l4 2" />,
  eligibility: (
    <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8" />
  ),
  certification: (
    <path d="M12 15a6 6 0 1 0 0-12 6 6 0 0 0 0 12ZM8.2 13.9 7 23l5-3 5 3-1.2-9.1" />
  ),
  fees: <path d="M3 7h18v12H3zM3 11h18M7 15h3" />,
};

function DetailIcon({ name }: { name: string }) {
  return (
    <span className="cp-detail-icon" aria-hidden="true">
      <svg
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {ICONS[name]}
      </svg>
    </span>
  );
}

export default async function CoursePage({ params }: Props) {
  const { slug } = await params;
  const found = await loadCourse(slug);
  if (!found) {
    const target = SLUG_PATTERN.test(slug)
      ? await resolveSlugRedirect("course", slug)
      : null;
    if (target) permanentRedirect(`/courses/${target}`);
    notFound();
  }
  const { course, preview } = found;
  const today = dubaiToday();
  const overviewHtml = sanitizeHtml(course.overview_html);
  const modules = course.modules.map((m) => ({
    title: m.title,
    html: sanitizeHtml(m.description_html),
  }));
  const faqs = course.faqs.map((f) => ({
    title: f.question,
    html: sanitizeHtml(f.answer_html),
  }));
  const batches = course.batches; // upcoming only, earliest first (shapeCourseDetail)
  const next = nextBatch(batches, today);
  const enquire = enquiryHref(course.slug);
  const waUrl = `${WA_BASE_URL}?text=${encodeURIComponent(`Hello Al Novelle, I would like to enquire about the ${course.title} programme.`)}`;
  const related = relatedCourses(course, await getPublishedCourses()).map(
    toCardData,
  );

  const details = [
    { key: "duration", label: "Duration", value: course.duration },
    { key: "eligibility", label: "Eligibility", value: course.eligibility },
    {
      key: "certification",
      label: "Certification",
      value: course.certification,
    },
    { key: "fees", label: "Fees", value: course.fees },
  ].filter((d): d is { key: string; label: string; value: string } =>
    Boolean(d.value?.trim()),
  );

  const jsonLd = coursePageJsonLd({
    title: course.title,
    slug: course.slug,
    description: courseSeoDescription({
      ...course,
      overview_text: htmlToText(overviewHtml),
    }),
    image: course.hero_image_url,
    fees: course.fees,
    duration: course.duration,
    batches,
    faqs: course.faqs.map((f) => ({
      question: f.question,
      answer_text: htmlToText(sanitizeHtml(f.answer_html)),
    })),
  });

  return (
    <>
      <main className="course-page">
        {!preview &&
          jsonLd.map((block, i) => (
            <script
              key={i}
              type="application/ld+json"
              dangerouslySetInnerHTML={{ __html: serializeJsonLd(block) }}
            />
          ))}
        <Navigation />

        {preview && (
          <div
            className="preview-banner"
            role="status"
            data-testid="preview-banner"
          >
            <strong>Preview — not public.</strong> Only signed-in staff can see
            this version.{" "}
            <a href={`/api/admin/preview/exit?type=course&slug=${course.slug}`}>
              Exit preview
            </a>
          </div>
        )}

        {/* 1 · Hero */}
        <section className="cp-hero">
          <div className="container">
            <div className="cp-hero-grid">
              <div>
                <nav aria-label="Breadcrumb">
                  <ol
                    className="cp-breadcrumb"
                    style={{
                      listStyle: "none",
                      padding: 0,
                      margin: "0 0 22px",
                    }}
                  >
                    <li>
                      <Link href="/">Home</Link>
                    </li>
                    <li aria-hidden="true">/</li>
                    <li>
                      <Link href="/courses">Courses</Link>
                    </li>
                    <li aria-hidden="true">/</li>
                    <li aria-current="page">{course.title}</li>
                  </ol>
                </nav>
                {course.category && (
                  <span className="cp-eyebrow">
                    {course.category} · Abu Dhabi
                  </span>
                )}
                {course.title_ar && (
                  <span
                    className="cp-arabic"
                    lang="ar"
                    dir="rtl"
                    style={{ textAlign: "left" }}
                  >
                    {course.title_ar}
                  </span>
                )}
                <h1 className="cp-title">{course.title}</h1>
                {course.tagline && (
                  <p className="cp-tagline">{course.tagline}</p>
                )}
                <div className="cp-ctas">
                  <Link
                    href={enquire}
                    className="cp-btn cp-btn--primary"
                    data-testid="course-enquire"
                  >
                    Enquire now
                  </Link>
                  <a
                    href={waUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="cp-btn cp-btn--outline"
                  >
                    <WhatsAppIcon />
                    Ask on WhatsApp
                  </a>
                </div>
              </div>
              <div className="cp-hero-media">
                {course.hero_image_url && (
                  <Image
                    src={course.hero_image_url}
                    alt={course.hero_image_alt || course.title}
                    fill
                    priority
                    sizes="(max-width: 1023px) 100vw, 580px"
                    style={{ objectFit: "cover" }}
                  />
                )}
                {course.badge && (
                  <span className="cp-hero-badge">{course.badge}</span>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* 2 · Key details (empty items hidden) */}
        {details.length > 0 && (
          <section className="cp-details" aria-label="Key details">
            <div className="container">
              <dl className="cp-details-list" data-testid="course-details">
                {details.map((d) => (
                  <div key={d.key} className="cp-detail">
                    <DetailIcon name={d.key} />
                    <div>
                      <dt className="cp-detail-label">{d.label}</dt>
                      <dd className="cp-detail-value">{d.value}</dd>
                    </div>
                  </div>
                ))}
              </dl>
            </div>
          </section>
        )}

        <section className="cp-body" aria-label="Course information">
          <div className="container">
            <div className="cp-layout">
              <div className="cp-main">
                {/* 3 · Overview */}
                {htmlToText(overviewHtml) && (
                  <section aria-labelledby="cp-overview">
                    <span className="cp-kicker">About the course</span>
                    <h2 className="cp-section-title" id="cp-overview">
                      Overview
                    </h2>
                    <div
                      className="article-body cp-overview"
                      dangerouslySetInnerHTML={{ __html: overviewHtml }}
                    />
                  </section>
                )}

                {/* 4 · Curriculum */}
                {modules.length > 0 && (
                  <section aria-labelledby="cp-curriculum">
                    <span className="cp-kicker">What you will learn</span>
                    <h2 className="cp-section-title" id="cp-curriculum">
                      Curriculum
                    </h2>
                    <CourseAccordion
                      items={modules}
                      numbered
                      testId="course-curriculum"
                    />
                  </section>
                )}

                {/* 5 · Upcoming batches */}
                <section
                  aria-labelledby="cp-batches"
                  data-testid="course-batches"
                >
                  <span className="cp-kicker">Intakes</span>
                  <h2 className="cp-section-title" id="cp-batches">
                    Upcoming batches
                  </h2>
                  {batches.length > 0 ? (
                    <ul className="cp-batches">
                      {batches.map((b) => (
                        <li key={b.id} className="cp-batch">
                          <span className="cp-batch-status">
                            {b.start_date < today ? "In progress" : "Upcoming"}
                          </span>
                          <p className="cp-batch-label">{b.label}</p>
                          <p className="cp-batch-date">
                            <time dateTime={b.start_date}>
                              {formatBatchRange(b)}
                            </time>
                          </p>
                          {b.schedule_note && (
                            <p className="cp-batch-note">{b.schedule_note}</p>
                          )}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <div className="cp-empty">
                      <p>Contact us for the next intake.</p>
                      <Link href={enquire} className="cp-btn cp-btn--primary">
                        Enquire now
                      </Link>
                    </div>
                  )}
                </section>

                {/* 6 · Trainers */}
                {course.trainers.length > 0 && (
                  <section aria-labelledby="cp-trainers">
                    <span className="cp-kicker">Your educators</span>
                    <h2 className="cp-section-title" id="cp-trainers">
                      {course.trainers.length === 1 ? "Trainer" : "Trainers"}
                    </h2>
                    <div className="cp-trainers">
                      {course.trainers.map((t) => (
                        <article key={t.id} className="cp-trainer">
                          {t.photo_url ? (
                            <Image
                              src={t.photo_url}
                              alt={t.photo_alt || t.name}
                              width={64}
                              height={64}
                              className="cp-trainer-photo"
                            />
                          ) : (
                            <span
                              className="cp-trainer-photo"
                              aria-hidden="true"
                            >
                              {t.name.charAt(0)}
                            </span>
                          )}
                          <div>
                            <h3 className="cp-trainer-name">{t.name}</h3>
                            {t.credentials && (
                              <p className="cp-trainer-cred">{t.credentials}</p>
                            )}
                            {t.bio && <p className="cp-trainer-bio">{t.bio}</p>}
                          </div>
                        </article>
                      ))}
                    </div>
                  </section>
                )}

                {/* 7 · FAQs */}
                {faqs.length > 0 && (
                  <section aria-labelledby="cp-faqs">
                    <span className="cp-kicker">Good to know</span>
                    <h2 className="cp-section-title" id="cp-faqs">
                      Frequently asked questions
                    </h2>
                    <CourseAccordion items={faqs} testId="course-faqs" />
                  </section>
                )}
              </div>

              {/* Sticky enquiry card (desktop) */}
              <aside
                className="cp-aside"
                aria-label="Enquire about this course"
              >
                <div className="cp-card" data-testid="course-sticky-card">
                  <h2 className="cp-card-title">
                    Interested in {course.title}?
                  </h2>
                  <dl className="cp-card-facts">
                    <div>
                      <dt>Next batch</dt>
                      <dd>
                        {next ? formatBatchRange(next, "short") : "Contact us"}
                      </dd>
                    </div>
                    {course.duration && (
                      <div>
                        <dt>Duration</dt>
                        <dd>{course.duration}</dd>
                      </div>
                    )}
                    {course.fees && (
                      <div>
                        <dt>Fees</dt>
                        <dd>{course.fees}</dd>
                      </div>
                    )}
                  </dl>
                  <Link href={enquire} className="cp-btn cp-btn--primary">
                    Enquire now
                  </Link>
                  <a
                    href={waUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="cp-btn cp-btn--outline"
                  >
                    <WhatsAppIcon />
                    Ask on WhatsApp
                  </a>
                </div>
              </aside>
            </div>
          </div>
        </section>

        {/* 8 · Related courses */}
        {related.length > 0 && (
          <section className="cp-related" aria-labelledby="cp-related">
            <div className="container">
              <span className="cp-kicker">Explore more</span>
              <h2 className="cp-section-title" id="cp-related">
                Related courses
              </h2>
              <div className="cp-related-grid">
                {related.map((c, i) => (
                  <CourseCard key={c.slug} course={c} index={i} />
                ))}
              </div>
            </div>
          </section>
        )}

        {/* 9 · Final CTA */}
        <section className="cp-cta-band">
          <div className="container">
            <h2>Ready to start {course.title}?</h2>
            <p>
              Tell us a little about yourself and our admissions team will share
              the next intake, fees and how to enrol.
            </p>
            <div className="cp-ctas">
              <Link href={enquire} className="cp-btn cp-btn--primary">
                Enquire now
              </Link>
              <Link href="/courses" className="cp-btn cp-btn--outline">
                View all courses
              </Link>
            </div>
          </div>
        </section>

        <Footer />
      </main>

      {/* Fixed UI lives outside <main>: the site's page-in animation leaves a transform on <main>,
        which would make position: fixed scroll with the page. */}
      <div className="cp-floating">
        {/* Sticky enquiry bar (mobile/tablet) */}
        <div className="cp-bar" data-testid="course-sticky-bar">
          <div className="cp-bar-text">
            <span className="cp-bar-title">{course.title}</span>
            <span className="cp-bar-sub">
              {next
                ? `Next batch: ${formatBatchRange(next, "short")}`
                : "Contact us for the next intake"}
            </span>
          </div>
          <Link href={enquire} className="cp-btn cp-btn--primary">
            Enquire
          </Link>
        </div>
        <CourseWhatsAppButton />
      </div>
    </>
  );
}
