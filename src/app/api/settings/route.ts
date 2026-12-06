// LEGACY: replaced in P3
// Legacy content.json settings API kept until site settings move to Supabase. Admin session required.
import { NextRequest, NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';
import { requireRole } from '@/lib/auth/session';
import { ADMIN_ONLY } from '@/lib/auth/roles';

const CONFIG_PATH = path.join(process.cwd(), 'src', 'content.json');

function readConfig() {
  try {
    const raw = fs.readFileSync(CONFIG_PATH, 'utf-8');
    return JSON.parse(raw);
  } catch {
    return {
      brandName: 'Al Novelle',
      phone: '+971 50 762 9543',
      email: 'hello@novelle.ae',
      address: 'Al Zahiyah, Abu Dhabi, UAE',
      homepage: {
        hero: {
          title: 'World-Class Aesthetic Training Programmes',
          subtitle: 'Courses & Workshops',
          description: 'Internationally aligned programmes in beauty therapy, laser technologies, semi-permanent makeup, and body slimming treatment education.',
          backgroundImage: '/academy-images/academy-approach-session.png',
        },
        bigStatement: {
          image1: '/academy-images/training-consultation.png',
          image2: '/academy-images/laser-device-training.png',
        },
        academyApproach: {
          image: '/academy-images/academy-approach-session.png',
        },
      },
    };
  }
}

function writeConfig(config: Record<string, unknown>) {
  // TODO [SUPABASE MIGRATION]: Vercel serverless functions are read-only.
  // This fs.writeFileSync will fail in production on Vercel.
  // Replace this with Supabase:
  // await supabase.from('settings').upsert({ id: 'global', ...config })
  fs.writeFileSync(CONFIG_PATH, JSON.stringify(config, null, 2));
}

export async function GET() {
  // Only the old admin read this; no public page does.
  const auth = await requireRole(ADMIN_ONLY);
  if (!auth.ok) return auth.response;
  return NextResponse.json(readConfig());
}

export async function POST(req: NextRequest) {
  const auth = await requireRole(ADMIN_ONLY);
  if (!auth.ok) return auth.response;

  const config = readConfig();
  const updatedConfig = {
    ...config,
    ...(await req.json()),
  };

  writeConfig(updatedConfig);
  return NextResponse.json(updatedConfig);
}
