-- Demo queries for The Founder's Carnet (PostgreSQL, database founders_carnet)

-- 1. Latest registered users
select id, email, role from users order by id desc limit 10;

-- 2. Readiness results per founder, average of the 7 dimension scores
select u.email, s.name as startup, s.stage,
       round(avg((d->>'score')::numeric), 1) as avg_score,
       count(*) as dimensions, r.created_at
from readiness_assessments r
join startups s on s.id = r.startup_id
join founder_profiles f on f.id = s.founder_profile_id
join users u on u.id = f.user_id
cross join lateral json_array_elements(r.result->'dimensions') d
group by u.email, s.name, s.stage, r.id, r.created_at
order by r.id desc
limit 5;

-- 3. Compliance knowledge base size
select (select count(*) from compliance_documents) as documents,
       (select count(*) from compliance_chunks) as chunks,
       (select count(*) from compliance_queries) as queries;

-- 4. Users per role
select role, count(*) as users from users group by role order by users desc;

-- 5. How many tables are in the database
select count(*) as total_tables
from information_schema.tables
where table_schema = 'public' and table_type = 'BASE TABLE';

-- 6. List of all tables
select table_name
from information_schema.tables
where table_schema = 'public' and table_type = 'BASE TABLE'
order by table_name;

-- 7. Row count of every table
select table_name,
       (xpath('/row/c/text()',
              query_to_xml(format('select count(*) as c from %I.%I', table_schema, table_name),
                           false, true, '')))[1]::text::int as row_count
from information_schema.tables
where table_schema = 'public' and table_type = 'BASE TABLE'
order by row_count desc;

-- 8. Columns of the main tables
select table_name, column_name, data_type
from information_schema.columns
where table_schema = 'public'
  and table_name in ('users', 'founder_profiles', 'startups', 'readiness_assessments')
order by table_name, ordinal_position;

-- 9. Foreign key relationships between tables
select tc.table_name as table_from, kcu.column_name as column_from,
       ccu.table_name as table_to, ccu.column_name as column_to
from information_schema.table_constraints tc
join information_schema.key_column_usage kcu on tc.constraint_name = kcu.constraint_name
join information_schema.constraint_column_usage ccu on tc.constraint_name = ccu.constraint_name
where tc.constraint_type = 'FOREIGN KEY' and tc.table_schema = 'public'
order by tc.table_name;

-- 10. Installed extensions (shows pgvector if used for compliance embeddings)
select extname, extversion from pg_extension order by extname;

-- 11. Founders with their startups and stage
select u.email, f.id as founder_profile_id, s.name as startup, s.stage
from founder_profiles f
join users u on u.id = f.user_id
left join startups s on s.founder_profile_id = f.id
order by f.id desc
limit 10;

-- 12. Startups per stage
select stage, count(*) as startups from startups group by stage order by startups desc;

-- 13. Readiness: number of assessments per startup and latest date
select s.name as startup, count(r.id) as assessments, max(r.created_at) as latest
from startups s
left join readiness_assessments r on r.startup_id = s.id
group by s.name
order by assessments desc
limit 10;

-- 14. Readiness: average score per dimension across all founders
select d->>'name' as dimension, round(avg((d->>'score')::numeric), 1) as avg_score
from readiness_assessments r
cross join lateral json_array_elements(r.result->'dimensions') d
group by d->>'name'
order by avg_score desc;

-- 15. Compliance: latest documents in the knowledge base
select * from compliance_documents order by id desc limit 10;

-- 16. Compliance: chunks per document (ASSUMED column: document_id)
select document_id, count(*) as chunks
from compliance_chunks
group by document_id
order by chunks desc
limit 10;

-- 17. Compliance: latest questions asked by users
select * from compliance_queries order by id desc limit 10;

select outcome, count(*) from compliance_queries group by outcome order by count(*) desc;
select id, left(question, 60) as question, outcome, latency_ms, created_at
from compliance_queries order by created_at desc limit 10;

-- 18. Profiles per role (talent, mentor and investor)
select (select count(*) from talent_profiles) as talent,
       (select count(*) from ecosystem_profiles e join users u on u.id = e.user_id where u.role = 'mentor') as mentors,
       (select count(*) from ecosystem_profiles e join users u on u.id = e.user_id where u.role = 'investor') as investors;

-- 19. Latest matches generated
select * from match_records order by id desc limit 10;

-- 20. Pitch practice sessions and number of turns
select s.id, count(t.id) as turns
from pitch_sessions s
left join pitch_turns t on t.session_id = s.id
group by s.id
order by s.id desc
limit 5;

-- 21. Verification and appeals flow
select (select count(*) from startup_verification_requests) as verification_requests,
       (select count(*) from verification_decisions) as decisions,
       (select count(*) from verification_appeals) as appeals;

-- 22. Job board and applications
select (select count(*) from job_listings) as jobs,
       (select count(*) from job_applications) as applications,
       (select count(*) from job_saves) as saves;

-- 23. Compliance citations stored with answers
select (select count(*) from compliance_queries) as queries,
       (select count(*) from compliance_citations) as citations;

-- 24. Admin view: all accounts with role and signup time (ASSUMED column: created_at)
select id, email, role, created_at from users order by created_at desc limit 20;

-- 24. Your pitch sessions
select s.id, s.persona, s.status, s.created_at, s.completed_at
from pitch_sessions s join users u on u.id = s.user_id
where u.email = 'a.ahmad99mehar@gmail.com'
order by s.id desc;

-- 25. Questions and answers in the latest pitch session
select t.turn_number, t.speaker, left(t.content, 120) as content
from pitch_turns t
where t.session_id = (select max(s.id) from pitch_sessions s join users u on u.id = s.user_id
                      where u.email = 'a.ahmad99mehar@gmail.com')
order by t.turn_number;

-- 26. Turns per pitch session (this should show about 10 questions)
select t.session_id, count(*) filter (where t.speaker <> 'founder') as questions, count(*) as total_turns
from pitch_turns t group by t.session_id order by t.session_id desc limit 5;

-- 27. Pitch scores saved for the session
select id, status, scores from pitch_sessions order by id desc limit 3;

-- 28. Compliance questions asked and whether they were answered or refused
select id, left(question, 70) as question, outcome, abstention_reason, passage_count, latency_ms
from compliance_queries order by id desc limit 10;