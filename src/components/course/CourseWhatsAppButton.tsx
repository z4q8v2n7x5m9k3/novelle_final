'use client';
import { useEffect, useState } from 'react';
import WhatsAppButton from '@/components/WhatsAppButton';

/**
 * The site's floating WhatsApp button, for course pages. From 1024 px the sticky enquiry card has
 * its own "Ask on WhatsApp" button, and the floating one would sit on top of the card's corner
 * while the card scrolls into place. So the floating button fades out (and leaves the tab order)
 * while the card is on screen, and comes back once it is gone. Below 1024 px the card is not
 * displayed, never intersects, and the button behaves as on every other page (DECISIONS #80).
 */
export default function CourseWhatsAppButton() {
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    const card = document.querySelector('[data-testid="course-sticky-card"]');
    if (!card || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(([entry]) => setHidden(entry.isIntersecting));
    io.observe(card);
    return () => io.disconnect();
  }, []);

  return (
    <div className={hidden ? 'cp-wa cp-wa--hidden' : 'cp-wa'} inert={hidden} data-testid="course-whatsapp-float">
      <WhatsAppButton />
    </div>
  );
}
