

-- Modmed Utilization Tracker — Complete Supabase Schema
-- Run in your Supabase SQL Editor if setting up a fresh Supabase project.

create table if not exists employees (
  id bigint generated always as identity primary key,
  name text not null unique,
  created_at timestamptz default now()
);

create table if not exists entries (
  id bigint generated always as identity primary key,
  employee text not null,
  date date not null,
  task_type text not null,
  count integer,
  hours numeric(6,2),
  jira_number text,
  description text,
  logged_at timestamptz default now()
);

create table if not exists issues (
  id bigint generated always as identity primary key,
  employee text not null,
  issue_date date not null,
  practice_name text,
  ca_name text,
  payer text,
  claim_id text,
  issue_type text,
  description text,
  jira_created boolean default false,
  jira_number text,
  expected_action text,
  discussions_count integer default 0,
  status text default 'In Progress',
  current_update text,
  aging_90_plus text default 'No',
  impacted_dollar numeric(12,2),
  claims_bucket text,
  resolved_at timestamptz,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table if not exists audit_tracker (
  id bigint generated always as identity primary key,
  audit_date date not null,
  employee text not null,
  practice_name text,
  audits_performed integer not null,
  errors_marked integer default 0,
  rebuttal boolean default false,
  rebuttal_accepted boolean default false,
  duplicate_audit boolean default false,
  duplicate_audit_id text,
  request_sent_quality boolean default false,
  duplicate_removed boolean default false,
  notes text,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table if not exists ca_agenda (
  id bigint generated always as identity primary key,
  meeting_date date not null,
  employee text not null,
  ca_name text not null,
  practice_name text,
  agenda_title text not null,
  agenda_points text,
  action_items text,
  meeting_status text default 'Planned',
  screenshots jsonb default '[]'::jsonb,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table if not exists gmed_agenda (
  id bigint generated always as identity primary key,
  meeting_date date not null,
  employee text not null,
  practice_name text,
  client_id text,
  firm text,
  qoi_name text,
  ca_name text,
  section text default 'Performance Metrics',
  agenda_title text not null,
  agenda_points text,
  discussion_notes text,
  action_items text,
  owner text,
  due_date date,
  priority text default 'Medium',
  item_status text default 'Planned',
  attachments jsonb default '[]'::jsonb,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table if not exists gmed_scorecards (
  id bigint generated always as identity primary key,
  meeting_date date not null,
  practice_name text not null,
  client_id text,
  firm text,
  qoi_name text,
  ca_name text,
  total_ar numeric(14,2),
  ar90_dollars numeric(14,2),
  denied_dollars numeric(14,2),
  dso numeric(8,2),
  ar_over_90 numeric(8,2),
  denial_rate numeric(8,2),
  kpi_score numeric(8,2),
  kpi_grade text,
  levers jsonb default '[]'::jsonb,
  tent_total_ar numeric(14,2),
  tent_ar90_dollars numeric(14,2),
  tent_denied_dollars numeric(14,2),
  tent_dso numeric(8,2),
  tent_ar_over_90 numeric(8,2),
  tent_denial_rate numeric(8,2),
  tent_kpi_score numeric(8,2),
  tent_kpi_grade text,
  notes text,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table if not exists appeals (
  id bigint generated always as identity primary key,
  appeal_date date not null,
  employee text not null,
  practice_name text,
  ca_name text,
  claim_id text,
  payer text,
  denial_code text,
  denial_reason text,
  appeal_type text default 'First Level',
  appeal_method text default 'Portal',
  appeal_deadline date,
  appeal_amount numeric,
  jira_created boolean default false,
  jira_number text,
  status text default 'Pending',
  outcome_notes text,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table if not exists evbv_records (
  id bigint generated always as identity primary key,
  audit_date date not null,
  auditor text not null,
  vendor text,
  username text,
  url text,
  business_unit text,
  specialty text,
  mrn text,
  date_of_service date,
  q1_appt_scheduled text,
  q2_elig_checked text,
  q3_elig_tasked text,
  q4_auth_required text,
  q5_records_sent text,
  q6_auth_10_days text,
  q7_auth_tasked text,
  q8_auth_linked text,
  q9_be_note text,
  q10_auth_note text,
  q11_auth_status text,
  qa_score integer default 0,
  comments text,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table if not exists practice_audits (
  id bigint generated always as identity primary key,
  audit_date date not null,
  auditor text not null,
  practice_name text,
  provider_name text,
  claim_id text,
  date_of_service date,
  payer text,
  bucket_type text,
  reason text,
  dollar_amount numeric(10,2),
  notes text,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table if not exists capa_records (
  id bigint generated always as identity primary key,
  record_date date not null,
  created_by text,
  firm_name text,
  business_unit text,
  denial_category text,
  denied_amount numeric,
  reason text,
  payer text,
  findings text,
  root_cause text,
  corrective_action text,
  preventive_action text,
  avoidable text default 'Avoidable',
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table if not exists kpi_metrics (
  id bigint generated always as identity primary key,
  week_ending date not null,
  business_unit text,
  total_ar numeric(14,2),
  adr numeric(14,2),
  ar90_dollars numeric(14,2),
  denied_dollars numeric(14,2),
  dso numeric(8,2),
  dso_manual boolean default false,
  ar_over_90 numeric(8,2),
  ar_manual boolean default false,
  denial_rate numeric(8,2),
  kpi_score numeric(8,2),
  kpi_grade text,
  levers jsonb default '[]'::jsonb,
  tent_total_ar numeric(14,2),
  tent_ar90_dollars numeric(14,2),
  tent_denied_dollars numeric(14,2),
  tent_dso numeric(8,2),
  tent_ar_over_90 numeric(8,2),
  tent_denial_rate numeric(8,2),
  tent_kpi_grade text,
  tent_kpi_score numeric(8,2),
  notes text,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table if not exists todos (
  id bigint generated always as identity primary key,
  owner text not null,
  title text not null,
  description text,
  priority text default 'medium',
  category text default 'Work',
  deadline date not null,
  deadline_time time,
  done boolean default false,
  completed_at timestamptz,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);
create index if not exists todos_owner_deadline_idx on todos (owner, deadline);

create table if not exists goal_daily_inputs (
  id bigint generated always as identity primary key,
  employee_id bigint not null references employees(id) on delete cascade,
  entry_date date not null,
  mcs_past_due_pct numeric(6,2),
  jira_out_of_tat_count integer,
  updated_by text,
  updated_at timestamptz default now(),
  unique (employee_id, entry_date)
);

create table if not exists goal_monthly_inputs (
  id bigint generated always as identity primary key,
  employee_id bigint not null references employees(id) on delete cascade,
  goal_year integer not null,
  goal_month integer not null,
  working_days integer,
  leaves_taken integer,
  pkt_score_pct numeric(6,2),
  ideas_submitted integer default 0,
  ideas_notes text,
  df_practices_count integer default 0,
  client_escalations integer default 0,
  warning_letter boolean default false,
  no_call_no_show boolean default false,
  updated_by text,
  updated_at timestamptz default now(),
  unique (employee_id, goal_year, goal_month)
);

create table if not exists audit_log (
  id bigint generated always as identity primary key,
  event_type text not null,
  username text,
  user_agent text,
  timestamp timestamptz default now()
);


-- Grants & RLS setup so client REST calls using the publishable/anon key work out of the box
grant usage on schema public to anon, authenticated;
grant all on all tables in schema public to anon, authenticated;
grant all on all sequences in schema public to anon, authenticated;

alter table employees disable row level security;
alter table entries disable row level security;
alter table issues disable row level security;
alter table audit_tracker disable row level security;
alter table ca_agenda disable row level security;
alter table gmed_agenda disable row level security;
alter table gmed_scorecards disable row level security;
alter table appeals disable row level security;
alter table evbv_records disable row level security;
alter table practice_audits disable row level security;
alter table capa_records disable row level security;
alter table kpi_metrics disable row level security;
alter table todos disable row level security;
alter table goal_daily_inputs disable row level security;
alter table goal_monthly_inputs disable row level security;
alter table audit_log disable row level security;

-- Reset all workspace data and keep only Tarak as the team member
truncate table entries, issues, audit_tracker, ca_agenda, gmed_agenda, gmed_scorecards,
  appeals, evbv_records, practice_audits, capa_records, kpi_metrics, todos,
  goal_daily_inputs, goal_monthly_inputs, audit_log restart identity cascade;
delete from employees where lower(name) <> 'tarak';
insert into employees (name) values ('Tarak') on conflict (name) do nothing;
notify pgrst, 'reload schema';
