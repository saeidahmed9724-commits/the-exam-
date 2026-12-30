-- 004: lock down exam_results.
-- Students may submit results (INSERT only); nobody can read them with the
-- public anon key. All reads go through service-role routes
-- (/api/exam-stats, /api/most-missed) or SECURITY DEFINER functions
-- (admin_registrations) which bypass RLS as the table owner.
alter table public.exam_results enable row level security;
revoke all on public.exam_results from anon, authenticated;
grant insert on public.exam_results to anon, authenticated;
drop policy if exists exam_results_public_insert on public.exam_results;
create policy exam_results_public_insert on public.exam_results
  for insert to anon, authenticated with check (true);
