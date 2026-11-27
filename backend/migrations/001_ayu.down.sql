-- Remove the account, profile and approved memory tables created by the initial migration.
BEGIN;

DROP TABLE ayu.memory;

DROP TABLE ayu.profiles;

DROP TABLE ayu.accounts;

DROP SCHEMA ayu;

COMMIT;
