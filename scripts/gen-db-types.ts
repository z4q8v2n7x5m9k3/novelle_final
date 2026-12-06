/**
 * Offline generator for src/types/database.ts in the same shape as
 * `supabase gen types typescript`. Used when Docker (and so `supabase gen types --local`)
 * is unavailable.
 *
 *   npm run db:types:offline                     # boots an embedded Postgres, applies migrations
 *   DATABASE_URL=postgres://... npm run db:types:offline   # introspects an existing database
 */
import fs from 'node:fs';
import path from 'node:path';
import pg from 'pg';
import { startEmbedded } from '../tests/db/support/embedded';

type Column = {
  table_name: string;
  column_name: string;
  udt_name: string;
  domain_name: string | null;
  base_udt: string | null;
  is_nullable: 'YES' | 'NO';
  column_default: string | null;
  is_identity: 'YES' | 'NO';
  is_generated: 'ALWAYS' | 'NEVER';
  ordinal_position: number;
};

type Fk = {
  constraint_name: string;
  table_name: string;
  columns: string[];
  ref_table: string;
  ref_columns: string[];
  one_to_one: boolean;
};

type Fn = {
  name: string;
  arg_names: string[] | null;
  /** Types of ALL arguments (IN and OUT/TABLE), aligned with arg_names / arg_modes. */
  arg_types: string[];
  /** null = all IN; otherwise i (in), o (out), b (inout), v (variadic), t (table column). */
  arg_modes: string[] | null;
  return_type: string;
  returns_set: boolean;
};

const TS_TYPES: Record<string, string> = {
  uuid: 'string',
  text: 'string',
  varchar: 'string',
  bpchar: 'string',
  citext: 'string',
  timestamptz: 'string',
  timestamp: 'string',
  date: 'string',
  time: 'string',
  int2: 'number',
  int4: 'number',
  int8: 'number',
  float4: 'number',
  float8: 'number',
  numeric: 'number',
  bool: 'boolean',
  json: 'Json',
  jsonb: 'Json',
  void: 'undefined', // what supabase gen types emits for RETURNS void
};

function tsType(udt: string): string {
  if (udt.startsWith('_')) return `${tsType(udt.slice(1))}[]`;
  return TS_TYPES[udt] ?? 'unknown';
}

const q = (s: string) => (/^[a-z_][a-z0-9_]*$/.test(s) ? s : JSON.stringify(s));

async function introspect(url: string) {
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  try {
    const tables = (
      await client.query<{ table_name: string }>(
        `select table_name from information_schema.tables
          where table_schema = 'public' and table_type = 'BASE TABLE' order by table_name`,
      )
    ).rows.map((r) => r.table_name);

    const columns = (
      await client.query<Column>(
        `select c.table_name, c.column_name, c.udt_name, c.domain_name,
                bt.typname as base_udt, c.is_nullable, c.column_default,
                c.is_identity, c.is_generated, c.ordinal_position
           from information_schema.columns c
           left join pg_type dt on dt.typname = c.domain_name
           left join pg_type bt on bt.oid = dt.typbasetype
          where c.table_schema = 'public'
          order by c.table_name, c.ordinal_position`,
      )
    ).rows;

    const fks = (
      await client.query<Fk>(
        `select con.conname as constraint_name,
                rel.relname as table_name,
                array(select a.attname from unnest(con.conkey) k join pg_attribute a
                        on a.attrelid = con.conrelid and a.attnum = k order by k)::text[] as columns,
                frel.relname as ref_table,
                array(select a.attname from unnest(con.confkey) k join pg_attribute a
                        on a.attrelid = con.confrelid and a.attnum = k order by k)::text[] as ref_columns,
                exists (select 1 from pg_constraint u
                         where u.conrelid = con.conrelid and u.contype in ('p', 'u')
                           and u.conkey::int[] @> con.conkey::int[] and u.conkey::int[] <@ con.conkey::int[]) as one_to_one
           from pg_constraint con
           join pg_class rel on rel.oid = con.conrelid
           join pg_namespace n on n.oid = rel.relnamespace
           join pg_class frel on frel.oid = con.confrelid
           join pg_namespace fn on fn.oid = frel.relnamespace
          where con.contype = 'f' and n.nspname = 'public' and fn.nspname = 'public'
          order by rel.relname, con.conname`,
      )
    ).rows;

    const fns = (
      await client.query<Fn>(
        `select p.proname::text as name, p.proargnames::text[] as arg_names,
                array(select t.typname from unnest(coalesce(p.proallargtypes, p.proargtypes::oid[])) with ordinality as a(oid, i) join pg_type t on t.oid = a.oid order by a.i)::text[] as arg_types,
                p.proargmodes::text[] as arg_modes,
                rt.typname::text as return_type,
                p.proretset as returns_set
           from pg_proc p
           join pg_namespace n on n.oid = p.pronamespace
           join pg_type rt on rt.oid = p.prorettype
          where n.nspname = 'public' and rt.typname <> 'trigger'
          order by p.proname`,
      )
    ).rows;

    return { tables, columns, fks, fns };
  } finally {
    await client.end();
  }
}

const POSTGREST_VERSION = '17.1';

// Helper types emitted verbatim by `supabase gen types typescript`.
const HELPERS = `type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
`;

function render({ tables, columns, fks, fns }: Awaited<ReturnType<typeof introspect>>) {
  const lines: string[] = [];
  const push = (s = '') => lines.push(s);

  push('// Generated by scripts/gen-db-types.ts (supabase gen types format). Do not edit by hand.');
  push('// Regenerate: npm run db:types (Docker) or npm run db:types:offline.');
  push('');
  push('export type Json =');
  push('  | string');
  push('  | number');
  push('  | boolean');
  push('  | null');
  push('  | { [key: string]: Json | undefined }');
  push('  | Json[]');
  push('');
  push('export type Database = {');
  push('  // Allows to automatically instantiate createClient with right options');
  push("  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)");
  push('  __InternalSupabase: {');
  // Mirrors the hosted project's PostgREST version as reported by `supabase gen types` (MCP).
  push(`    PostgrestVersion: ${JSON.stringify(POSTGREST_VERSION)}`);
  push('  }');
  push('  public: {');
  push('    Tables: {');
  for (const table of tables) {
    const cols = columns
      .filter((c) => c.table_name === table)
      .sort((a, b) => (a.column_name < b.column_name ? -1 : a.column_name > b.column_name ? 1 : 0));
    const typeOf = (c: Column) => {
      const t = tsType(c.domain_name ? (c.base_udt ?? 'text') : c.udt_name);
      // supabase gen types marks NOT NULL json/jsonb as NonNullable<Json>.
      return t === 'Json' && c.is_nullable === 'NO' ? 'NonNullable<Json>' : t;
    };
    push(`      ${q(table)}: {`);
    push('        Row: {');
    for (const c of cols) push(`          ${q(c.column_name)}: ${typeOf(c)}${c.is_nullable === 'YES' ? ' | null' : ''}`);
    push('        }');
    push('        ComputedFields: never');
    push('        Insert: {');
    for (const c of cols) {
      if (c.is_generated === 'ALWAYS') continue;
      const optional = c.is_nullable === 'YES' || c.column_default !== null || c.is_identity === 'YES';
      push(`          ${q(c.column_name)}${optional ? '?' : ''}: ${typeOf(c)}${c.is_nullable === 'YES' ? ' | null' : ''}`);
    }
    push('        }');
    push('        Update: {');
    for (const c of cols) {
      if (c.is_generated === 'ALWAYS') continue;
      push(`          ${q(c.column_name)}?: ${typeOf(c)}${c.is_nullable === 'YES' ? ' | null' : ''}`);
    }
    push('        }');
    const rels = fks
      .filter((f) => f.table_name === table)
      .sort((a, b) => (a.constraint_name < b.constraint_name ? -1 : 1));
    if (rels.length === 0) {
      push('        Relationships: []');
    } else {
      push('        Relationships: [');
      for (const f of rels) {
        push('          {');
        push(`            foreignKeyName: ${JSON.stringify(f.constraint_name)}`);
        push(`            columns: ${JSON.stringify(f.columns)}`);
        push(`            isOneToOne: ${f.one_to_one}`);
        push(`            referencedRelation: ${JSON.stringify(f.ref_table)}`);
        push(`            referencedColumns: ${JSON.stringify(f.ref_columns)}`);
        push('          },');
      }
      push('        ]');
    }
    push('      }');
  }
  push('    }');
  push('    Views: {');
  push('      [_ in never]: never');
  push('    }');
  push('    Functions: {');
  for (const fn of fns) {
    const names = fn.arg_names ?? [];
    const modeOf = (i: number) => fn.arg_modes?.[i] ?? 'i';
    const args: string[] = [];
    const outCols: string[] = [];
    fn.arg_types.forEach((type, i) => {
      const name = names[i];
      if (!name) return;
      const mode = modeOf(i);
      if (mode === 'i' || mode === 'b' || mode === 'v') args.push(`${q(name)}: ${tsType(type)}`);
      if (mode === 'o' || mode === 'b' || mode === 't') outCols.push(`${q(name)}: ${tsType(type)}`);
    });
    const base = outCols.length ? `{ ${outCols.join('; ')} }` : tsType(fn.return_type);
    push(`      ${q(fn.name)}: {`);
    push(`        Args: ${args.length ? `{ ${args.join('; ')} }` : 'never'}`);
    push(`        Returns: ${fn.returns_set ? `${base}[]` : base}`);
    push('      }');
  }
  push('    }');
  push('    Enums: {');
  push('      [_ in never]: never');
  push('    }');
  push('    CompositeTypes: {');
  push('      [_ in never]: never');
  push('    }');
  push('  }');
  push('}');
  push('');
  push(HELPERS);
  return lines.join('\n');
}

async function main() {
  const external = process.env.DATABASE_URL;
  const embedded = external ? null : await startEmbedded();
  const url = external ?? embedded!.url;
  try {
    const out = render(await introspect(url));
    const target = path.resolve(__dirname, '..', 'src', 'types', 'database.ts');
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, out);
    process.stdout.write(`wrote ${path.relative(process.cwd(), target)}\n`);
  } finally {
    await embedded?.stop();
  }
}

main().catch((err) => {
  process.stderr.write(`${(err as Error).message}\n`);
  process.exit(1);
});
