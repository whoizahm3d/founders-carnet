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
