-- Runs only on a fresh Compose volume, before the API creates its tables.
\getenv app_password APP_DB_PASSWORD
CREATE ROLE sweety_app LOGIN PASSWORD :'app_password';
GRANT USAGE, CREATE ON SCHEMA public TO sweety_app;
