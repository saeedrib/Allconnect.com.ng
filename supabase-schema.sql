-- AllConnect Student Support Initiative — Supabase schema
-- Existing live project already has these tables and live applicant data.
-- This is a reference/bootstrap script for a NEW project only.
-- Do not drop, truncate, or blindly re-run policy replacements on production.
create extension if not exists pgcrypto;

create table if not exists public.profiles (
 id uuid primary key references auth.users(id) on delete cascade,
 full_name text, phone text, date_of_birth date,
 gender text check (gender is null or gender in ('male','female','other')),
 address text, created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create table if not exists public.user_roles (
 user_id uuid primary key references auth.users(id) on delete cascade,
 role text not null default 'student' check (role in ('student','admin')),
 created_at timestamptz not null default now()
);
create table if not exists public.loan_applications (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 tracking_id text not null unique default ('AC-2026-'||upper(substr(replace(gen_random_uuid()::text,'-',''),1,4))),
 status text not null default 'pending' check (status in ('pending','under_review','approved','declined','needs_information')),
 loan_type text not null default 'institutional', academic_session text,
 institution_name text, student_id text, course_of_study text,
 study_level text, year_of_study text,
 personal_details jsonb not null default '{}'::jsonb,
 education_details jsonb not null default '{}'::jsonb,
 parent_details jsonb not null default '{}'::jsonb,
 payment_details jsonb not null default '{}'::jsonb,
 document_paths jsonb not null default '[]'::jsonb,
 admin_note text, submitted_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 withdrawal_enabled boolean not null default false
);
create table if not exists public.student_payout_details (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null unique references auth.users(id) on delete cascade,
 account_name text not null check (char_length(trim(account_name)) between 2 and 120),
 account_number text not null check (account_number ~ '^[0-9]{10}$'),
 bank_name text not null check (char_length(trim(bank_name)) between 2 and 120),
 nin text not null check (nin ~ '^[0-9]{11}$'),
 consent_confirmed boolean not null default false check (consent_confirmed=true),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 bank_verification_status text not null default 'pending' check (bank_verification_status in ('pending','verified','rejected')),
 bank_admin_note text, bank_reviewed_at timestamptz,
 nin_verification_status text not null default 'pending' check (nin_verification_status in ('pending','verified','rejected')),
 nin_admin_note text, nin_reviewed_at timestamptz
);
create table if not exists public.student_documents (
 id uuid primary key default gen_random_uuid(),
 application_id uuid not null references public.loan_applications(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade,
 document_type text not null default 'supporting_document',
 storage_path text not null, original_filename text not null,
 mime_type text not null check (mime_type in ('application/pdf','image/jpeg','image/png')),
 size_bytes bigint not null check (size_bytes>0 and size_bytes<=10485760),
 status text not null default 'pending' check (status in ('pending','approved','rejected')),
 admin_note text, uploaded_at timestamptz not null default now(), reviewed_at timestamptz
);
create table if not exists public.student_receipts (
 id uuid primary key default gen_random_uuid(),
 application_id uuid not null references public.loan_applications(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade,
 storage_path text not null, original_filename text not null,
 mime_type text not null check (mime_type in ('application/pdf','image/jpeg','image/png')),
 size_bytes bigint not null check (size_bytes>0 and size_bytes<=10485760),
 status text not null default 'pending' check (status in ('pending','verified','rejected')),
 admin_note text, uploaded_at timestamptz not null default now(), reviewed_at timestamptz
);
create table if not exists public.withdrawal_requests (
 id uuid primary key default gen_random_uuid(),
 application_id uuid not null unique references public.loan_applications(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade,
 amount numeric not null default 115000 check (amount=115000),
 status text not null default 'requested' check (status in ('requested','paid','declined')),
 student_message text, admin_note text,
 requested_at timestamptz not null default now(), processed_at timestamptz
);

create index if not exists loan_applications_user_submitted_idx on public.loan_applications(user_id,submitted_at desc);
create index if not exists student_documents_application_uploaded_idx on public.student_documents(application_id,uploaded_at desc);
create index if not exists student_receipts_application_uploaded_idx on public.student_receipts(application_id,uploaded_at desc);
create index if not exists withdrawal_requests_status_requested_idx on public.withdrawal_requests(status,requested_at desc);

create or replace function public.is_current_user_admin()
returns boolean language sql stable security definer set search_path=public as $$
 select exists(select 1 from public.user_roles ur where ur.user_id=(select auth.uid()) and ur.role='admin');
$$;
revoke all on function public.is_current_user_admin() from public,anon;
grant execute on function public.is_current_user_admin() to authenticated;

alter table public.profiles enable row level security;
alter table public.user_roles enable row level security;
alter table public.loan_applications enable row level security;
alter table public.student_payout_details enable row level security;
alter table public.student_documents enable row level security;
alter table public.student_receipts enable row level security;
alter table public.withdrawal_requests enable row level security;

-- RLS policies. Admin status is stored in user_roles, not user-editable metadata.
drop policy if exists "Users can view own profile" on public.profiles;
create policy "Users can view own profile" on public.profiles for select to authenticated using ((select auth.uid())=id);
drop policy if exists "Admins view all profiles" on public.profiles;
create policy "Admins view all profiles" on public.profiles for select to authenticated using (public.is_current_user_admin());
drop policy if exists "Users can insert own profile" on public.profiles;
create policy "Users can insert own profile" on public.profiles for insert to authenticated with check ((select auth.uid())=id);
drop policy if exists "Users can update own profile" on public.profiles;
create policy "Users can update own profile" on public.profiles for update to authenticated using ((select auth.uid())=id) with check ((select auth.uid())=id);

drop policy if exists "Users can view own role" on public.user_roles;
create policy "Users can view own role" on public.user_roles for select to authenticated using ((select auth.uid())=user_id);

drop policy if exists "Students view own applications" on public.loan_applications;
create policy "Students view own applications" on public.loan_applications for select to authenticated using ((select auth.uid())=user_id);
drop policy if exists "Admins view all applications" on public.loan_applications;
create policy "Admins view all applications" on public.loan_applications for select to authenticated using (public.is_current_user_admin());
drop policy if exists "Students create own applications" on public.loan_applications;
create policy "Students create own applications" on public.loan_applications for insert to authenticated with check ((select auth.uid())=user_id);
drop policy if exists "Students update own applications" on public.loan_applications;
create policy "Students update own applications" on public.loan_applications for update to authenticated using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id);
drop policy if exists "Admins update all applications" on public.loan_applications;
create policy "Admins update all applications" on public.loan_applications for update to authenticated using (public.is_current_user_admin()) with check (public.is_current_user_admin());

drop policy if exists "Students view own payout details" on public.student_payout_details;
create policy "Students view own payout details" on public.student_payout_details for select to authenticated using ((select auth.uid())=user_id);
drop policy if exists "Admins view all payout details" on public.student_payout_details;
create policy "Admins view all payout details" on public.student_payout_details for select to authenticated using (public.is_current_user_admin());
drop policy if exists "Students insert own payout details" on public.student_payout_details;
create policy "Students insert own payout details" on public.student_payout_details for insert to authenticated with check ((select auth.uid())=user_id and consent_confirmed=true);
drop policy if exists "Students update own payout details" on public.student_payout_details;
create policy "Students update own payout details" on public.student_payout_details for update to authenticated using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id and consent_confirmed=true);
drop policy if exists "Admins update bank and NIN verification" on public.student_payout_details;
create policy "Admins update bank and NIN verification" on public.student_payout_details for update to authenticated using (public.is_current_user_admin()) with check (public.is_current_user_admin());

drop policy if exists "Students and admins view own documents" on public.student_documents;
create policy "Students and admins view own documents" on public.student_documents for select to authenticated using ((select auth.uid())=user_id or public.is_current_user_admin());
drop policy if exists "Students upload own documents" on public.student_documents;
create policy "Students upload own documents" on public.student_documents for insert to authenticated with check ((select auth.uid())=user_id and status='pending' and reviewed_at is null and exists(select 1 from public.loan_applications a where a.id=application_id and a.user_id=(select auth.uid())));
drop policy if exists "Admins review student documents" on public.student_documents;
create policy "Admins review student documents" on public.student_documents for update to authenticated using (public.is_current_user_admin()) with check (public.is_current_user_admin());

drop policy if exists "Students and admins view receipts" on public.student_receipts;
create policy "Students and admins view receipts" on public.student_receipts for select to authenticated using ((select auth.uid())=user_id or public.is_current_user_admin());
drop policy if exists "Students upload own receipts" on public.student_receipts;
create policy "Students upload own receipts" on public.student_receipts for insert to authenticated with check ((select auth.uid())=user_id and status='pending' and reviewed_at is null and exists(select 1 from public.loan_applications a where a.id=application_id and a.user_id=(select auth.uid())));
drop policy if exists "Admins review receipts" on public.student_receipts;
create policy "Admins review receipts" on public.student_receipts for update to authenticated using (public.is_current_user_admin()) with check (public.is_current_user_admin());

drop policy if exists "Students and admins view withdrawal requests" on public.withdrawal_requests;
create policy "Students and admins view withdrawal requests" on public.withdrawal_requests for select to authenticated using ((select auth.uid())=user_id or public.is_current_user_admin());
drop policy if exists "Eligible students request withdrawal" on public.withdrawal_requests;
create policy "Eligible students request withdrawal" on public.withdrawal_requests for insert to authenticated with check (
 (select auth.uid())=user_id and status='requested' and amount=115000
 and exists(select 1 from public.loan_applications a where a.id=application_id and a.user_id=(select auth.uid()) and a.withdrawal_enabled=true)
 and exists(select 1 from public.student_receipts r where r.application_id=withdrawal_requests.application_id and r.user_id=(select auth.uid()) and r.status='verified')
);
drop policy if exists "Admins process withdrawal requests" on public.withdrawal_requests;
create policy "Admins process withdrawal requests" on public.withdrawal_requests for update to authenticated using (public.is_current_user_admin()) with check (public.is_current_user_admin());

-- Prevent students from editing admin-only decisions on their own rows.
create or replace function public.prevent_student_admin_field_changes()
returns trigger language plpgsql security invoker set search_path=public as $
begin
 if not public.is_current_user_admin() then
  if tg_table_name='loan_applications' then
   if new.status is distinct from old.status
    or new.withdrawal_enabled is distinct from old.withdrawal_enabled
    or new.admin_note is distinct from old.admin_note then
    raise exception 'Only an AllConnect administrator can change application review or disbursement fields.' using errcode='42501';
   end if;
  elsif tg_table_name='student_payout_details' then
   if new.bank_verification_status is distinct from old.bank_verification_status
    or new.bank_admin_note is distinct from old.bank_admin_note
    or new.bank_reviewed_at is distinct from old.bank_reviewed_at
    or new.nin_verification_status is distinct from old.nin_verification_status
    or new.nin_admin_note is distinct from old.nin_admin_note
    or new.nin_reviewed_at is distinct from old.nin_reviewed_at then
    raise exception 'Only an AllConnect administrator can change Bank or NIN verification.' using errcode='42501';
   end if;
  end if;
 end if;
 return new;
end;
$;
drop trigger if exists guard_student_application_admin_fields on public.loan_applications;
create trigger guard_student_application_admin_fields before update on public.loan_applications
for each row execute function public.prevent_student_admin_field_changes();
drop trigger if exists guard_student_payout_admin_fields on public.student_payout_details;
create trigger guard_student_payout_admin_fields before update on public.student_payout_details
for each row execute function public.prevent_student_admin_field_changes();

-- Private file bucket (PDF/JPG/PNG, 10 MB).
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('loan-documents','loan-documents',false,10485760,array['application/pdf','image/jpeg','image/png'])
on conflict(id) do update set public=false,file_size_limit=10485760,allowed_mime_types=excluded.allowed_mime_types;
drop policy if exists "Students upload own loan documents" on storage.objects;
create policy "Students upload own loan documents" on storage.objects for insert to authenticated with check (bucket_id='loan-documents' and (storage.foldername(name))[1]=(select auth.uid())::text);
drop policy if exists "Students read own loan documents" on storage.objects;
create policy "Students read own loan documents" on storage.objects for select to authenticated using (bucket_id='loan-documents' and ((storage.foldername(name))[1]=(select auth.uid())::text or public.is_current_user_admin()));
drop policy if exists "Students delete own loan documents" on storage.objects;
create policy "Students delete own loan documents" on storage.objects for delete to authenticated using (bucket_id='loan-documents' and (storage.foldername(name))[1]=(select auth.uid())::text);

-- Admin bootstrap: run after the two admin users have registered in Supabase Auth.
insert into public.user_roles(user_id,role)
select id,'admin' from auth.users
where lower(email) in ('yahyasaidumodibbo@gmail.com','saiduyahyamodibbo@gmail.com')
on conflict(user_id) do update set role='admin';

-- Smoke-test counts after setup.
select 'profiles' table_name,count(*) row_count from public.profiles
union all select 'applications',count(*) from public.loan_applications
union all select 'payout_details',count(*) from public.student_payout_details
union all select 'supporting_documents',count(*) from public.student_documents
union all select 'receipts',count(*) from public.student_receipts
union all select 'withdrawal_requests',count(*) from public.withdrawal_requests;
