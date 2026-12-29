-- Everything the app stores lives in its own schema; neon_auth and older tables are never touched.
CREATE TABLE scanner.profiles (
    user_id      text PRIMARY KEY,              -- Neon Auth user id (JWT "sub")
    email        text,
    role         text NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
    created_at   timestamptz NOT NULL DEFAULT now(),
    last_seen_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE scanner.consents (
    id             bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id        text NOT NULL REFERENCES scanner.profiles ON DELETE CASCADE,
    kind           text NOT NULL,
    granted        boolean NOT NULL,
    policy_version text NOT NULL,
    created_at     timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX consents_user_idx ON scanner.consents (user_id);

CREATE TABLE scanner.scans (
    id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id      text REFERENCES scanner.profiles ON DELETE CASCADE,  -- NULL for guests
    product_name text NOT NULL,
    brand        text,
    barcode      text,
    source       text NOT NULL,
    verdict      text NOT NULL,
    health_score int,                           -- NULL when the label was too incomplete to score
    rule_version text NOT NULL,
    engine       text NOT NULL,
    result       jsonb,                         -- full report, stored for signed-in users only
    created_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX scans_user_idx ON scanner.scans (user_id, created_at DESC);
CREATE INDEX scans_created_idx ON scanner.scans (created_at DESC);

CREATE TABLE scanner.reviews (
    id               bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id          text REFERENCES scanner.profiles ON DELETE CASCADE,
    product_name     text NOT NULL,
    barcode          text,
    rating           int NOT NULL CHECK (rating BETWEEN 1 AND 5),
    report_accurate  boolean NOT NULL,
    flag_wrong_label boolean NOT NULL,
    comment          text NOT NULL DEFAULT '',
    created_at       timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX reviews_product_idx ON scanner.reviews (lower(product_name), id DESC);

CREATE TABLE scanner.collected_products (
    id                 bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name               text NOT NULL,
    price_inr          numeric,
    barcode            text,
    is_high_risk       boolean NOT NULL,
    expected_additives jsonb NOT NULL DEFAULT '[]',
    notes              text NOT NULL DEFAULT '',
    created_at         timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE scanner.collected_images (
    product_id   bigint NOT NULL REFERENCES scanner.collected_products ON DELETE CASCADE,
    side         text NOT NULL CHECK (side IN ('front', 'back')),
    content_type text NOT NULL,
    data         bytea NOT NULL,
    PRIMARY KEY (product_id, side)
);

-- One table for the three caches: Open Food Facts products, AI explanations, translations.
CREATE TABLE scanner.cache (
    kind       text NOT NULL,
    key        text NOT NULL,
    value      jsonb NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (kind, key)
);
CREATE INDEX cache_created_idx ON scanner.cache (created_at);

CREATE TABLE scanner.usage_counters (
    subject      text NOT NULL,                 -- hashed IP, user id, or 'global'
    window_start timestamptz NOT NULL,
    window_secs  int NOT NULL,
    units        int NOT NULL,
    PRIMARY KEY (subject, window_secs, window_start)
);
