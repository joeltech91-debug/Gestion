CREATE TABLE IF NOT EXISTS public.users (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    first_name TEXT NOT NULL,
    full_name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    password TEXT NOT NULL,

    db_user_name_iv TEXT NOT NULL,
    db_password_iv TEXT NOT NULL,
    db_host_iv TEXT NOT NULL,
    db_port_iv TEXT NOT NULL,
    db_name_iv TEXT NOT NULL,
    db_table_name_iv TEXT NOT NULL,

    db_user_name_data TEXT NOT NULL,
    db_password_data TEXT NOT NULL,
    db_host_data TEXT NOT NULL,
    db_port_data TEXT NOT NULL,
    db_name_data TEXT NOT NULL,
    db_table_name_data TEXT NOT NULL,

    db_user_name_tag TEXT NOT NULL,
    db_password_tag TEXT NOT NULL,
    db_host_tag TEXT NOT NULL,
    db_port_tag TEXT NOT NULL,
    db_name_tag TEXT NOT NULL,
    db_table_name_tag TEXT NOT NULL,

    is_active INTEGER NOT NULL DEFAULT 1,
    date_limite TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '30 days'),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS users_email_idx ON public.users (email);
