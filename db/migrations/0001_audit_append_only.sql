-- 0001_audit_append_only.sql: Tamper-evident hash chain and append-only enforcement

CREATE OR REPLACE FUNCTION trustvault_audit_before_insert()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  v_prev_hash TEXT;
  v_created_at_utc TEXT;
  v_payload TEXT;
BEGIN
  -- Serialize chain linking across concurrent transactions
  PERFORM pg_advisory_xact_lock(948271625);

  SELECT entry_hash
    INTO v_prev_hash
    FROM audit_log
   ORDER BY seq DESC
   LIMIT 1;

  IF v_prev_hash IS NULL THEN
    v_prev_hash := repeat('0', 64);
  END IF;

  NEW.seq := COALESCE(NEW.seq, nextval('audit_log_seq_seq'));
  NEW.created_at := COALESCE(NEW.created_at, clock_timestamp());
  NEW.metadata := COALESCE(NEW.metadata, '{}'::jsonb);
  NEW.prev_hash := v_prev_hash;

  v_created_at_utc := to_char(
    NEW.created_at AT TIME ZONE 'UTC',
    'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'
  );

  v_payload := concat_ws(
    '|',
    NEW.seq::text,
    NEW.prev_hash,
    COALESCE(NEW.actor_id, ''),
    COALESCE(NEW.actor_email, ''),
    NEW.action,
    COALESCE(NEW.document_id::text, ''),
    COALESCE(NEW.share_id::text, ''),
    NEW.metadata::text,
    v_created_at_utc
  );

  NEW.entry_hash := encode(sha256(convert_to(v_payload, 'UTF8')), 'hex');
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_audit_log_chain_insert ON audit_log;
CREATE TRIGGER trg_audit_log_chain_insert
  BEFORE INSERT ON audit_log
  FOR EACH ROW
  EXECUTE FUNCTION trustvault_audit_before_insert();

CREATE OR REPLACE FUNCTION trustvault_audit_block_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'audit_log is append-only: % is forbidden', TG_OP
    USING ERRCODE = '42501';
END;
$$;

DROP TRIGGER IF EXISTS trg_audit_log_no_update_delete ON audit_log;
CREATE TRIGGER trg_audit_log_no_update_delete
  BEFORE UPDATE OR DELETE ON audit_log
  FOR EACH ROW
  EXECUTE FUNCTION trustvault_audit_block_mutation();

DROP TRIGGER IF EXISTS trg_audit_log_no_truncate ON audit_log;
CREATE TRIGGER trg_audit_log_no_truncate
  BEFORE TRUNCATE ON audit_log
  FOR EACH STATEMENT
  EXECUTE FUNCTION trustvault_audit_block_mutation();

