CREATE FUNCTION touch_updated_at() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at := statement_timestamp() AT TIME ZONE 'UTC';
  RETURN NEW;
END;
$$;

CREATE TABLE standard_families (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  description text NOT NULL DEFAULT '',
  created_at timestamp NOT NULL DEFAULT (statement_timestamp() AT TIME ZONE 'UTC'),
  updated_at timestamp NOT NULL DEFAULT (statement_timestamp() AT TIME ZONE 'UTC'),
  deleted_at timestamp
);

CREATE TABLE standards (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id uuid NOT NULL REFERENCES standard_families(id),
  code text NOT NULL,
  title text NOT NULL,
  edition text NOT NULL,
  is_current boolean NOT NULL DEFAULT true,
  type text NOT NULL CHECK (type IN ('overview', 'profile', 'assessment_certification', 'guide')),
  audience text NOT NULL DEFAULT '',
  purpose text NOT NULL DEFAULT '',
  introduction text NOT NULL DEFAULT '',
  profiles text[] NOT NULL DEFAULT '{}',
  main_content text NOT NULL DEFAULT '',
  sources jsonb NOT NULL DEFAULT '[]' CHECK (jsonb_typeof(sources) = 'array'),
  official_url text NOT NULL,
  access_type text NOT NULL CHECK (access_type IN ('free', 'paid', 'institutional')),
  created_at timestamp NOT NULL DEFAULT (statement_timestamp() AT TIME ZONE 'UTC'),
  updated_at timestamp NOT NULL DEFAULT (statement_timestamp() AT TIME ZONE 'UTC'),
  deleted_at timestamp
);

CREATE TABLE standard_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source_standard_id uuid NOT NULL REFERENCES standards(id),
  target_standard_id uuid NOT NULL REFERENCES standards(id),
  CHECK (source_standard_id <> target_standard_id),
  created_at timestamp NOT NULL DEFAULT (statement_timestamp() AT TIME ZONE 'UTC'),
  updated_at timestamp NOT NULL DEFAULT (statement_timestamp() AT TIME ZONE 'UTC'),
  deleted_at timestamp
);

CREATE TABLE sections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  standard_id uuid NOT NULL REFERENCES standards(id),
  parent_id uuid,
  type text NOT NULL CHECK (type IN ('process', 'activity', 'task', 'section')),
  code text NOT NULL,
  name text NOT NULL,
  sort_order integer NOT NULL DEFAULT 0,
  UNIQUE (standard_id, id),
  FOREIGN KEY (standard_id, parent_id) REFERENCES sections(standard_id, id),
  CHECK (parent_id <> id),
  created_at timestamp NOT NULL DEFAULT (statement_timestamp() AT TIME ZONE 'UTC'),
  updated_at timestamp NOT NULL DEFAULT (statement_timestamp() AT TIME ZONE 'UTC'),
  deleted_at timestamp
);

CREATE TABLE items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  standard_id uuid NOT NULL,
  section_id uuid NOT NULL,
  code text NOT NULL,
  statement text NOT NULL,
  expected_work_product text NOT NULL DEFAULT '',
  responsible_roles text[] NOT NULL DEFAULT '{}',
  sort_order integer NOT NULL DEFAULT 0,
  UNIQUE (standard_id, id),
  FOREIGN KEY (standard_id, section_id) REFERENCES sections(standard_id, id),
  created_at timestamp NOT NULL DEFAULT (statement_timestamp() AT TIME ZONE 'UTC'),
  updated_at timestamp NOT NULL DEFAULT (statement_timestamp() AT TIME ZONE 'UTC'),
  deleted_at timestamp
);

CREATE TABLE users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  email text NOT NULL CHECK (email = lower(btrim(email))),
  role text NOT NULL CHECK (role IN ('administrator', 'evaluator', 'consultant')),
  password_hash text NOT NULL,
  created_at timestamp NOT NULL DEFAULT (statement_timestamp() AT TIME ZONE 'UTC'),
  updated_at timestamp NOT NULL DEFAULT (statement_timestamp() AT TIME ZONE 'UTC'),
  deleted_at timestamp
);

CREATE TABLE sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id),
  expires_at timestamp NOT NULL,
  created_at timestamp NOT NULL DEFAULT (statement_timestamp() AT TIME ZONE 'UTC'),
  updated_at timestamp NOT NULL DEFAULT (statement_timestamp() AT TIME ZONE 'UTC'),
  deleted_at timestamp
);

CREATE TABLE assessment_subjects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  type text NOT NULL CHECK (type IN ('organization', 'project')),
  name text NOT NULL,
  team_size integer NOT NULL CHECK (team_size > 0),
  target_profile text NOT NULL,
  created_at timestamp NOT NULL DEFAULT (statement_timestamp() AT TIME ZONE 'UTC'),
  updated_at timestamp NOT NULL DEFAULT (statement_timestamp() AT TIME ZONE 'UTC'),
  deleted_at timestamp
);

CREATE TABLE assessments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  subject_id uuid NOT NULL REFERENCES assessment_subjects(id),
  standard_id uuid NOT NULL REFERENCES standards(id),
  evaluator_id uuid NOT NULL REFERENCES users(id),
  assessed_at timestamp NOT NULL DEFAULT (statement_timestamp() AT TIME ZONE 'UTC'),
  closed_at timestamp,
  header_snapshot jsonb NOT NULL,
  compliance_percentage numeric DEFAULT 0 CHECK (compliance_percentage BETWEEN 0 AND 100),
  implementation_status text DEFAULT 'NOT_STARTED' CHECK (implementation_status IN (
    'NOT_STARTED', 'STARTED', 'IN_PROGRESS', 'NEAR_COMPLIANT', 'COMPLIANT'
  )),
  evidence_complete boolean NOT NULL DEFAULT false,
  UNIQUE (standard_id, id),
  CHECK ((compliance_percentage IS NULL) = (implementation_status IS NULL)),
  created_at timestamp NOT NULL DEFAULT (statement_timestamp() AT TIME ZONE 'UTC'),
  updated_at timestamp NOT NULL DEFAULT (statement_timestamp() AT TIME ZONE 'UTC'),
  deleted_at timestamp
);

CREATE TABLE responses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  assessment_id uuid NOT NULL,
  standard_id uuid NOT NULL,
  item_id uuid NOT NULL,
  process_id uuid,
  position integer NOT NULL CHECK (position >= 0),
  item_snapshot jsonb NOT NULL,
  value text CHECK (value IN ('C', 'P', 'NC', 'NA')),
  notes text,
  assignee_id uuid REFERENCES users(id),
  assignee_name text,
  answered_at timestamp,
  improvement_action text,
  UNIQUE (assessment_id, item_id),
  FOREIGN KEY (standard_id, assessment_id) REFERENCES assessments(standard_id, id),
  FOREIGN KEY (standard_id, item_id) REFERENCES items(standard_id, id),
  FOREIGN KEY (standard_id, process_id) REFERENCES sections(standard_id, id),
  created_at timestamp NOT NULL DEFAULT (statement_timestamp() AT TIME ZONE 'UTC'),
  updated_at timestamp NOT NULL DEFAULT (statement_timestamp() AT TIME ZONE 'UTC'),
  deleted_at timestamp
);

CREATE TABLE evidence (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  response_id uuid NOT NULL REFERENCES responses(id),
  type text NOT NULL CHECK (type IN ('file', 'link')),
  description text NOT NULL DEFAULT '',
  s3_key text UNIQUE,
  file_name text,
  mime_type text,
  size_bytes bigint CHECK (size_bytes >= 0),
  external_url text,
  CHECK (
    (type = 'file' AND s3_key IS NOT NULL AND file_name IS NOT NULL
      AND mime_type IS NOT NULL AND size_bytes IS NOT NULL AND external_url IS NULL)
    OR (type = 'link' AND external_url IS NOT NULL AND s3_key IS NULL
      AND file_name IS NULL AND mime_type IS NULL AND size_bytes IS NULL)
  ),
  created_at timestamp NOT NULL DEFAULT (statement_timestamp() AT TIME ZONE 'UTC'),
  updated_at timestamp NOT NULL DEFAULT (statement_timestamp() AT TIME ZONE 'UTC'),
  deleted_at timestamp
);

CREATE TABLE reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  assessment_id uuid NOT NULL REFERENCES assessments(id),
  generated_by uuid NOT NULL REFERENCES users(id),
  format text NOT NULL CHECK (format IN ('PDF', 'XLSX')),
  generated_at timestamp NOT NULL DEFAULT (statement_timestamp() AT TIME ZONE 'UTC'),
  report_data jsonb NOT NULL,
  request_key uuid NOT NULL,
  UNIQUE (generated_by, request_key),
  created_at timestamp NOT NULL DEFAULT (statement_timestamp() AT TIME ZONE 'UTC'),
  updated_at timestamp NOT NULL DEFAULT (statement_timestamp() AT TIME ZONE 'UTC'),
  deleted_at timestamp
);

CREATE TABLE report_deliveries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  report_id uuid NOT NULL REFERENCES reports(id),
  recipient_id uuid NOT NULL REFERENCES users(id),
  recipient_email text NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN (
    'pending', 'processing', 'sent', 'failed', 'indeterminate'
  )),
  attempt_count integer NOT NULL DEFAULT 0 CHECK (attempt_count >= 0),
  attempted_at timestamp,
  details text,
  lease_token uuid,
  lease_expires_at timestamp,
  UNIQUE (report_id, recipient_id),
  CHECK ((lease_token IS NULL) = (lease_expires_at IS NULL)),
  CHECK ((status = 'processing') = (lease_token IS NOT NULL)),
  created_at timestamp NOT NULL DEFAULT (statement_timestamp() AT TIME ZONE 'UTC'),
  updated_at timestamp NOT NULL DEFAULT (statement_timestamp() AT TIME ZONE 'UTC'),
  deleted_at timestamp
);

CREATE TRIGGER touch_standard_families BEFORE UPDATE ON standard_families
FOR EACH ROW EXECUTE FUNCTION touch_updated_at();

CREATE TRIGGER touch_standards BEFORE UPDATE ON standards
FOR EACH ROW EXECUTE FUNCTION touch_updated_at();

CREATE TRIGGER touch_standard_links BEFORE UPDATE ON standard_links
FOR EACH ROW EXECUTE FUNCTION touch_updated_at();

CREATE TRIGGER touch_sections BEFORE UPDATE ON sections
FOR EACH ROW EXECUTE FUNCTION touch_updated_at();

CREATE TRIGGER touch_items BEFORE UPDATE ON items
FOR EACH ROW EXECUTE FUNCTION touch_updated_at();

CREATE TRIGGER touch_users BEFORE UPDATE ON users
FOR EACH ROW EXECUTE FUNCTION touch_updated_at();

CREATE TRIGGER touch_sessions BEFORE UPDATE ON sessions
FOR EACH ROW EXECUTE FUNCTION touch_updated_at();

CREATE TRIGGER touch_assessment_subjects BEFORE UPDATE ON assessment_subjects
FOR EACH ROW EXECUTE FUNCTION touch_updated_at();

CREATE TRIGGER touch_assessments BEFORE UPDATE ON assessments
FOR EACH ROW EXECUTE FUNCTION touch_updated_at();

CREATE TRIGGER touch_responses BEFORE UPDATE ON responses
FOR EACH ROW EXECUTE FUNCTION touch_updated_at();

CREATE TRIGGER touch_evidence BEFORE UPDATE ON evidence
FOR EACH ROW EXECUTE FUNCTION touch_updated_at();

CREATE TRIGGER touch_reports BEFORE UPDATE ON reports
FOR EACH ROW EXECUTE FUNCTION touch_updated_at();

CREATE TRIGGER touch_report_deliveries BEFORE UPDATE ON report_deliveries
FOR EACH ROW EXECUTE FUNCTION touch_updated_at();

CREATE UNIQUE INDEX active_family_names ON standard_families (name) WHERE deleted_at IS NULL;
CREATE UNIQUE INDEX active_standard_editions ON standards (family_id, code, edition) WHERE deleted_at IS NULL;
CREATE UNIQUE INDEX current_standard_parts ON standards (family_id, code) WHERE deleted_at IS NULL AND is_current;
CREATE UNIQUE INDEX active_standard_links ON standard_links (source_standard_id, target_standard_id) WHERE deleted_at IS NULL;
CREATE UNIQUE INDEX active_section_codes ON sections (standard_id, code) WHERE deleted_at IS NULL;
CREATE UNIQUE INDEX active_item_codes ON items (standard_id, code) WHERE deleted_at IS NULL;
CREATE UNIQUE INDEX active_user_emails ON users (email) WHERE deleted_at IS NULL;
CREATE INDEX active_user_sessions ON sessions (user_id) WHERE deleted_at IS NULL;
CREATE INDEX active_sections_order ON sections (standard_id, sort_order) WHERE deleted_at IS NULL;
CREATE INDEX active_items_order ON items (standard_id, sort_order) WHERE deleted_at IS NULL;
CREATE INDEX active_assessments_history ON assessments (subject_id, assessed_at DESC, id DESC) WHERE deleted_at IS NULL;
CREATE INDEX active_response_order ON responses (assessment_id, position, id) WHERE deleted_at IS NULL;
CREATE INDEX active_response_filter ON responses (assessment_id, process_id, value, position, id) WHERE deleted_at IS NULL;
CREATE INDEX active_evidence_by_response ON evidence (response_id) WHERE deleted_at IS NULL;
CREATE INDEX active_delivery_by_report ON report_deliveries (report_id) WHERE deleted_at IS NULL;
CREATE INDEX active_delivery_queue ON report_deliveries (status, lease_expires_at, created_at) WHERE deleted_at IS NULL;
