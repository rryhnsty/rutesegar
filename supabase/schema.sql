-- Skema Basis Data RuteSegar (Supabase / PostgreSQL)
-- Catatan: Status risiko TIDAK disimpan di tabel, melainkan dihitung dari expiry_at saat dibaca.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sku_name text NOT NULL,
  category text NOT NULL,
  hpp_price integer NOT NULL CHECK (hpp_price >= 0),
  normal_price integer NOT NULL CHECK (normal_price >= 0)
);

CREATE TABLE IF NOT EXISTS inventory_batches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  qty_remaining integer NOT NULL CHECK (qty_remaining >= 0),
  expiry_at timestamptz NOT NULL
);

CREATE TABLE IF NOT EXISTS agent_proposals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  discount_pct numeric(6, 4) NOT NULL CHECK (discount_pct >= 0),
  is_below_hpp boolean NOT NULL DEFAULT false,
  promo_copy text NOT NULL,
  status text NOT NULL DEFAULT 'pending',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS proposal_batches (
  proposal_id uuid NOT NULL REFERENCES agent_proposals(id) ON DELETE CASCADE,
  batch_id uuid NOT NULL REFERENCES inventory_batches(id) ON DELETE CASCADE,
  qty integer NOT NULL CHECK (qty >= 0),
  PRIMARY KEY (proposal_id, batch_id)
);

CREATE TABLE IF NOT EXISTS flash_sale_catalog (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  proposal_id uuid NOT NULL REFERENCES agent_proposals(id) ON DELETE CASCADE,
  sale_price integer NOT NULL CHECK (sale_price >= 0),
  active_until timestamptz NOT NULL,
  is_published boolean NOT NULL DEFAULT false
);

CREATE TABLE IF NOT EXISTS trace_approval_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  proposal_id uuid REFERENCES agent_proposals(id) ON DELETE SET NULL,
  tool_name text NOT NULL,
  summary text NOT NULL,
  decision text NOT NULL,
  decided_at timestamptz NOT NULL DEFAULT now()
);

-- Indeks untuk query stok dan relasi utama
CREATE INDEX IF NOT EXISTS idx_inventory_batches_product_id ON inventory_batches(product_id);
CREATE INDEX IF NOT EXISTS idx_inventory_batches_expiry_at ON inventory_batches(expiry_at);
CREATE INDEX IF NOT EXISTS idx_proposal_batches_batch_id ON proposal_batches(batch_id);
CREATE INDEX IF NOT EXISTS idx_flash_sale_catalog_proposal_id ON flash_sale_catalog(proposal_id);
CREATE INDEX IF NOT EXISTS idx_trace_approval_logs_proposal_id ON trace_approval_logs(proposal_id);

-- Aktifkan Row Level Security pada semua tabel.
-- Tanpa policy untuk role anon/authenticated, akses klien browser ditolak otomatis;
-- akses hanya dilakukan dari server Next.js menggunakan SUPABASE_SECRET_KEY.
ALTER TABLE products ENABLE ROW LEVEL SECURITY;
ALTER TABLE inventory_batches ENABLE ROW LEVEL SECURITY;
ALTER TABLE agent_proposals ENABLE ROW LEVEL SECURITY;
ALTER TABLE proposal_batches ENABLE ROW LEVEL SECURITY;
ALTER TABLE flash_sale_catalog ENABLE ROW LEVEL SECURITY;
ALTER TABLE trace_approval_logs ENABLE ROW LEVEL SECURITY;

-- Pastikan role server (service_role / SUPABASE_SECRET_KEY) memiliki izin akses tabel
GRANT USAGE ON SCHEMA public TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
  products,
  inventory_batches,
  agent_proposals,
  proposal_batches,
  flash_sale_catalog,
  trace_approval_logs
TO service_role;
