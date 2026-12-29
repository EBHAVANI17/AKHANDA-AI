-- Hourly totals per API route and AI provider. Holds no user data.
CREATE TABLE scanner.metrics (
    hour     timestamptz NOT NULL,
    name     text NOT NULL,
    total    int NOT NULL,
    failed   int NOT NULL,
    total_ms bigint NOT NULL,
    max_ms   int NOT NULL,
    PRIMARY KEY (hour, name)
);
