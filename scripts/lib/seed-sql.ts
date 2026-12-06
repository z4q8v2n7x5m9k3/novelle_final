import type { SeedPlan } from "./seed-plan";

function lit(v: unknown): string {
  if (v === null || v === undefined) return "null";
  if (typeof v === "boolean") return v ? "true" : "false";
  if (typeof v === "number") {
    if (!Number.isFinite(v)) throw new Error(`Non-finite number in seed: ${v}`);
    return String(v);
  }
  if (Array.isArray(v) && v.every((x) => typeof x === "string")) {
    return `array[${v.map(lit).join(", ")}]::text[]`;
  }
  if (typeof v === "object") return `${lit(JSON.stringify(v))}::jsonb`;
  return `'${String(v).replace(/'/g, "''")}'`;
}

const IDENT = /^[a-z_][a-z0-9_]*$/;
function ident(name: string) {
  if (!IDENT.test(name)) throw new Error(`Unsafe identifier: ${name}`);
  return name;
}

function insert(
  table: string,
  row: Record<string, unknown>,
  conflict: string,
  raw: Record<string, string> = {},
) {
  const cols = [...Object.keys(row), ...Object.keys(raw)].map(ident);
  const vals = [...Object.values(row).map(lit), ...Object.values(raw)];
  return `insert into public.${ident(table)} (${cols.join(", ")}) values (${vals.join(", ")}) on conflict (${conflict}) do nothing;`;
}

const bySlug = (table: string, slug: string) =>
  `(select id from public.${ident(table)} where slug = ${lit(slug)})`;

/** One insert-only transaction equivalent to applySeedPlan(plan, writer, false). */
export function buildSeedSql(plan: SeedPlan): string {
  const out: string[] = ["begin;"];

  for (const a of plan.authors) out.push(insert("authors", a, "slug"));
  for (const c of plan.categories) out.push(insert("categories", c, "slug"));
  for (const t of plan.trainers) out.push(insert("trainers", t, "slug"));

  for (const { author_slug, category_slugs, ...p } of plan.posts) {
    out.push(
      insert("posts", p, "slug", { author_id: bySlug("authors", author_slug) }),
    );
    for (const c of category_slugs) {
      out.push(
        `insert into public.post_categories (post_id, category_id) values (${bySlug("posts", p.slug)}, ${bySlug("categories", c)}) on conflict do nothing;`,
      );
    }
  }

  for (const { trainer_slugs, ...c } of plan.courses) {
    out.push(insert("courses", c, "slug"));
    trainer_slugs.forEach((t, position) => {
      out.push(
        `insert into public.course_trainers (course_id, trainer_id, position) values (${bySlug("courses", c.slug)}, ${bySlug("trainers", t)}, ${position}) on conflict do nothing;`,
      );
    });
  }

  // site_settings.value is jsonb: always JSON-encode, even for bare strings.
  for (const s of plan.settings) {
    out.push(
      `insert into public.site_settings (key, value) values (${lit(s.key)}, ${lit(JSON.stringify(s.value))}::jsonb) on conflict (key) do nothing;`,
    );
  }

  out.push("commit;");
  return out.join("\n") + "\n";
}
