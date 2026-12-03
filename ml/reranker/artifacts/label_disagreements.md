# Pilot Label Disagreements

Pilot pairs where the primary and second labeler grades differ by 1 or more.

Total disagreements: 11

## Talent (4)

### S0060__T0015

- Primary grade: 0 | Reason: Work mode clash and no salary overlap results in a grade of 0.
- Second grade: 1 | Reason: Shared skills match, but salary overlap is no.

Key factors:
- sector_fit: 1.0
- stage_fit: 0.0
- skill_overlap: 0.25
- availability_fit: 1.0
- ticket_fit: 1.0
- cosine_similarity: 0.849973
- same_city: 0
- salary_fit: 0.0
- work_mode_fit: 0.0

Profile text sent to labeler:

```text
Candidate type: talent

Startup profile:
- Name: Synthetic Venture 0060
- Sector: E-commerce
- Stage: scaling
- Location: Rawalpindi
- Business model: Per-transaction fee with a monthly base plan
- Traction level: none (Pre-launch product with no active customers yet.)
- Customers: 0
- Monthly revenue (PKR): none
- Team size: 100
- Registered (SECP or NTN): yes
- Verified: yes
- Needed skills: logistics, growth
- Funding need (PKR): 134000000.0 to 162100000.0
- Summary: Synthetic E-commerce startup at scaling stage in Rawalpindi with a team of 100, seeking skills in logistics, growth.
- Offered salary (PKR/month): 80000.0 to 178429.0
- Startup work mode: onsite

Candidate profile:
- Sector: E-commerce
- Preferred stages: mvp
- Skills: digital commerce, inventory, growth
- Availability: open (open: yes)
- Location: Lahore
- Verified: yes
- Summary: Talent in Lahore focused on E-commerce with 3 years experience and skills in digital commerce, inventory, growth.
- Has GitHub: yes
- Years experience: 3
- Expected salary (PKR/month): 200000.0 to 400000.0
- Preferred work mode: remote
- Employment type: full_time

Pre-computed facts (correct, do not recompute):
- Same sector: yes
- Candidate preferred stages include the startup stage: no
- Shared skills: growth
- Same city: no
- Salary overlap (inclusive, touching ranges count as overlap): no
- Work mode: clash
```

### S0060__T0060

- Primary grade: 0 | Reason: No shared skills results in a grade of 0.
- Second grade: 1 | Reason: Same sector match, but salary overlap is no.

Key factors:
- sector_fit: 1.0
- stage_fit: 1.0
- skill_overlap: 0.0
- availability_fit: 1.0
- ticket_fit: 1.0
- cosine_similarity: 0.868377
- same_city: 0
- salary_fit: 0.0
- work_mode_fit: 0.5

Profile text sent to labeler:

```text
Candidate type: talent

Startup profile:
- Name: Synthetic Venture 0060
- Sector: E-commerce
- Stage: scaling
- Location: Rawalpindi
- Business model: Per-transaction fee with a monthly base plan
- Traction level: none (Pre-launch product with no active customers yet.)
- Customers: 0
- Monthly revenue (PKR): none
- Team size: 100
- Registered (SECP or NTN): yes
- Verified: yes
- Needed skills: logistics, growth
- Funding need (PKR): 134000000.0 to 162100000.0
- Summary: Synthetic E-commerce startup at scaling stage in Rawalpindi with a team of 100, seeking skills in logistics, growth.
- Offered salary (PKR/month): 80000.0 to 178429.0
- Startup work mode: onsite

Candidate profile:
- Sector: E-commerce
- Preferred stages: scaling, idea, mvp
- Skills: inventory, react, payments
- Availability: open (open: yes)
- Location: Faisalabad
- Verified: yes
- Summary: Talent in Faisalabad focused on E-commerce with 10 years experience and skills in inventory, react, payments.
- Has GitHub: yes
- Years experience: 10
- Expected salary (PKR/month): 400000.0 to 800000.0
- Preferred work mode: hybrid
- Employment type: part_time

Pre-computed facts (correct, do not recompute):
- Same sector: yes
- Candidate preferred stages include the startup stage: yes
- Shared skills: none
- Same city: no
- Salary overlap (inclusive, touching ranges count as overlap): no
- Work mode: hybrid compromise
```

### S0109__T0021

- Primary grade: 1 | Reason: Salary overlap exists but no shared skills or sector match limits the grade to 1.
- Second grade: 0 | Reason: Candidate T0021 has no shared skills and no sector match resulting in grade 0.

Key factors:
- sector_fit: 0.0
- stage_fit: 1.0
- skill_overlap: 0.0
- availability_fit: 1.0
- ticket_fit: 1.0
- cosine_similarity: 0.851731
- same_city: 1
- salary_fit: 1.0
- work_mode_fit: 1.0

Profile text sent to labeler:

```text
Candidate type: talent

Startup profile:
- Name: Synthetic Venture 0109
- Sector: Fintech
- Stage: idea
- Location: Karachi
- Business model: Marketplace commission on completed orders
- Traction level: none (Pre-launch product with no active customers yet.)
- Customers: 0
- Monthly revenue (PKR): none
- Team size: 1
- Registered (SECP or NTN): no
- Verified: yes
- Needed skills: accounting, risk analytics, postgresql
- Funding need (PKR): 900000.0 to 3900000.0
- Summary: Synthetic Fintech startup at idea stage in Karachi with a team of 1, seeking skills in accounting, risk analytics, postgresql.
- Offered salary (PKR/month): 200000.0 to 332512.0
- Startup work mode: onsite

Candidate profile:
- Sector: Healthtech
- Preferred stages: scaling, idea, mvp
- Skills: python, hl7, product ops, data privacy
- Availability: open (open: yes)
- Location: Karachi
- Verified: yes
- Summary: Talent in Karachi focused on Healthtech with 2 years experience and skills in python, hl7, product ops, data privacy.
- Has GitHub: no
- Years experience: 2
- Expected salary (PKR/month): 80000.0 to 200000.0
- Preferred work mode: onsite
- Employment type: full_time

Pre-computed facts (correct, do not recompute):
- Same sector: no
- Candidate preferred stages include the startup stage: yes
- Shared skills: none
- Same city: yes
- Salary overlap (inclusive, touching ranges count as overlap): yes
- Work mode: match
```

### S0109__T0056

- Primary grade: 1 | Reason: Salary overlap exists but no shared skills or sector match limits the grade to 1.
- Second grade: 0 | Reason: Candidate T0056 has no shared skills and no sector match resulting in grade 0.

Key factors:
- sector_fit: 0.0
- stage_fit: 1.0
- skill_overlap: 0.0
- availability_fit: 1.0
- ticket_fit: 1.0
- cosine_similarity: 0.851728
- same_city: 1
- salary_fit: 1.0
- work_mode_fit: 1.0

Profile text sent to labeler:

```text
Candidate type: talent

Startup profile:
- Name: Synthetic Venture 0109
- Sector: Fintech
- Stage: idea
- Location: Karachi
- Business model: Marketplace commission on completed orders
- Traction level: none (Pre-launch product with no active customers yet.)
- Customers: 0
- Monthly revenue (PKR): none
- Team size: 1
- Registered (SECP or NTN): no
- Verified: yes
- Needed skills: accounting, risk analytics, postgresql
- Funding need (PKR): 900000.0 to 3900000.0
- Summary: Synthetic Fintech startup at idea stage in Karachi with a team of 1, seeking skills in accounting, risk analytics, postgresql.
- Offered salary (PKR/month): 200000.0 to 332512.0
- Startup work mode: onsite

Candidate profile:
- Sector: Edtech
- Preferred stages: mvp, idea
- Skills: python, curriculum design
- Availability: open (open: yes)
- Location: Karachi
- Verified: yes
- Summary: Talent in Karachi focused on Edtech with 1 years experience and skills in python, curriculum design.
- Has GitHub: no
- Years experience: 1
- Expected salary (PKR/month): 80000.0 to 200000.0
- Preferred work mode: onsite
- Employment type: full_time

Pre-computed facts (correct, do not recompute):
- Same sector: no
- Candidate preferred stages include the startup stage: yes
- Shared skills: none
- Same city: yes
- Salary overlap (inclusive, touching ranges count as overlap): yes
- Work mode: match
```

## Mentor (4)

### S0060__M0024

- Primary grade: 1 | Reason: Sector match and stage match, but no shared skills (growth is shared, but grade is capped by city).
- Second grade: 2 | Reason: Same sector, stage match, shared skills, but different city lowers the grade to 2.

Key factors:
- sector_fit: 1.0
- stage_fit: 1.0
- skill_overlap: 0.2
- availability_fit: 1.0
- ticket_fit: 1.0
- cosine_similarity: 0.876378
- same_city: 0

Profile text sent to labeler:

```text
Candidate type: mentor

Startup profile:
- Name: Synthetic Venture 0060
- Sector: E-commerce
- Stage: scaling
- Location: Rawalpindi
- Business model: Per-transaction fee with a monthly base plan
- Traction level: none (Pre-launch product with no active customers yet.)
- Customers: 0
- Monthly revenue (PKR): none
- Team size: 100
- Registered (SECP or NTN): yes
- Verified: yes
- Needed skills: logistics, growth
- Funding need (PKR): 134000000.0 to 162100000.0
- Summary: Synthetic E-commerce startup at scaling stage in Rawalpindi with a team of 100, seeking skills in logistics, growth.

Candidate profile:
- Sector: E-commerce
- Preferred stages: idea, scaling, mvp
- Skills: digital commerce, inventory, growth, react
- Availability: open (open: yes)
- Location: Faisalabad
- Verified: yes
- Summary: Mentor in Faisalabad advising E-commerce teams at idea, scaling, mvp stages on digital commerce, inventory, growth, react.

Pre-computed facts (correct, do not recompute):
- Same sector: yes
- Candidate preferred stages include the startup stage: yes
- Shared skills: growth
- Same city: no
```

### S0060__M0029

- Primary grade: 0 | Reason: No sector match and no shared skills.
- Second grade: 1 | Reason: No sector match with 1 shared skill results in at most grade 1.

Key factors:
- sector_fit: 0.0
- stage_fit: 1.0
- skill_overlap: 0.2
- availability_fit: 1.0
- ticket_fit: 1.0
- cosine_similarity: 0.846301
- same_city: 0

Profile text sent to labeler:

```text
Candidate type: mentor

Startup profile:
- Name: Synthetic Venture 0060
- Sector: E-commerce
- Stage: scaling
- Location: Rawalpindi
- Business model: Per-transaction fee with a monthly base plan
- Traction level: none (Pre-launch product with no active customers yet.)
- Customers: 0
- Monthly revenue (PKR): none
- Team size: 100
- Registered (SECP or NTN): yes
- Verified: yes
- Needed skills: logistics, growth
- Funding need (PKR): 134000000.0 to 162100000.0
- Summary: Synthetic E-commerce startup at scaling stage in Rawalpindi with a team of 100, seeking skills in logistics, growth.

Candidate profile:
- Sector: Edtech
- Preferred stages: scaling, idea, growth
- Skills: python, growth, mobile, react
- Availability: open (open: yes)
- Location: Lahore
- Verified: yes
- Summary: Mentor in Lahore advising Edtech teams at scaling, idea, growth stages on python, growth, mobile, react.

Pre-computed facts (correct, do not recompute):
- Same sector: no
- Candidate preferred stages include the startup stage: yes
- Shared skills: growth
- Same city: no
```

### S0152__M0003

- Primary grade: 0 | Reason: No sector match and only one shared skill results in a grade of 0 due to different city.
- Second grade: 1 | Reason: Different sector, candidate preferred stages include the startup stage, shared skills: python, different city.

Key factors:
- sector_fit: 0.0
- stage_fit: 1.0
- skill_overlap: 0.333333
- availability_fit: 1.0
- ticket_fit: 1.0
- cosine_similarity: 0.858078
- same_city: 0

Profile text sent to labeler:

```text
Candidate type: mentor

Startup profile:
- Name: Synthetic Venture 0152
- Sector: Climate tech
- Stage: growth
- Location: Lahore
- Business model: Per-transaction fee with a monthly base plan
- Traction level: moderate (265 active customers and monthly revenue PKR 503,162.)
- Customers: 265
- Monthly revenue (PKR): 503162
- Team size: 39
- Registered (SECP or NTN): yes
- Verified: yes
- Needed skills: python, iot
- Funding need (PKR): 49400000.0 to 53100000.0
- Summary: Synthetic Climate tech startup at growth stage in Lahore with a team of 39, seeking skills in python, iot.

Candidate profile:
- Sector: Healthtech
- Preferred stages: growth, idea
- Skills: product ops, python
- Availability: open (open: yes)
- Location: Islamabad
- Verified: yes
- Summary: Mentor in Islamabad advising Healthtech teams at growth, idea stages on product ops, python.

Pre-computed facts (correct, do not recompute):
- Same sector: no
- Candidate preferred stages include the startup stage: yes
- Shared skills: python
- Same city: no
```

### S0152__M0035

- Primary grade: 1 | Reason: Sector matches but stage does not, and only one shared skill is present.
- Second grade: 2 | Reason: Same sector, candidate preferred stages do not include the startup stage, shared skills: iot, same city.

Key factors:
- sector_fit: 1.0
- stage_fit: 0.0
- skill_overlap: 0.25
- availability_fit: 1.0
- ticket_fit: 1.0
- cosine_similarity: 0.878218
- same_city: 1

Profile text sent to labeler:

```text
Candidate type: mentor

Startup profile:
- Name: Synthetic Venture 0152
- Sector: Climate tech
- Stage: growth
- Location: Lahore
- Business model: Per-transaction fee with a monthly base plan
- Traction level: moderate (265 active customers and monthly revenue PKR 503,162.)
- Customers: 265
- Monthly revenue (PKR): 503162
- Team size: 39
- Registered (SECP or NTN): yes
- Verified: yes
- Needed skills: python, iot
- Funding need (PKR): 49400000.0 to 53100000.0
- Summary: Synthetic Climate tech startup at growth stage in Lahore with a team of 39, seeking skills in python, iot.

Candidate profile:
- Sector: Climate tech
- Preferred stages: mvp, scaling
- Skills: iot, hardware, data analytics
- Availability: open (open: yes)
- Location: Lahore
- Verified: yes
- Summary: Mentor in Lahore advising Climate tech teams at mvp, scaling stages on iot, hardware, data analytics.

Pre-computed facts (correct, do not recompute):
- Same sector: yes
- Candidate preferred stages include the startup stage: no
- Shared skills: iot
- Same city: yes
```

## Investor (3)

### S0109__I0007

- Primary grade: 0 | Reason: No sector match and no shared skills.
- Second grade: 1 | Reason: No sector match, different city, but candidate preferred stages include the startup stage

Key factors:
- sector_fit: 0.0
- stage_fit: 1.0
- skill_overlap: 0.0
- availability_fit: 1.0
- ticket_fit: 1.0
- cosine_similarity: 0.877509
- same_city: 1

Profile text sent to labeler:

```text
Candidate type: investor

Startup profile:
- Name: Synthetic Venture 0109
- Sector: Fintech
- Stage: idea
- Location: Karachi
- Business model: Marketplace commission on completed orders
- Traction level: none (Pre-launch product with no active customers yet.)
- Customers: 0
- Monthly revenue (PKR): none
- Team size: 1
- Registered (SECP or NTN): no
- Verified: yes
- Needed skills: accounting, risk analytics, postgresql
- Funding need (PKR): 900000.0 to 3900000.0
- Summary: Synthetic Fintech startup at idea stage in Karachi with a team of 1, seeking skills in accounting, risk analytics, postgresql.

Candidate profile:
- Sector: Agritech
- Preferred stages: idea, growth
- Skills: mobile, supply chain, iot
- Availability: open (open: yes)
- Location: Karachi
- Verified: yes
- Summary: Investor in Karachi backing Agritech startups at idea, growth stages.
- Ticket range (PKR): 500000.0 to 5000000.0

Pre-computed facts (correct, do not recompute):
- Same sector: no
- Candidate preferred stages include the startup stage: yes
- Shared skills: none
- Same city: yes
- Ticket range vs funding need: fits
```

### S0109__I0022

- Primary grade: 0 | Reason: No sector match and no shared skills.
- Second grade: 1 | Reason: No sector match but at least 1 shared skill

Key factors:
- sector_fit: 0.0
- stage_fit: 0.0
- skill_overlap: 0.25
- availability_fit: 1.0
- ticket_fit: 1.0
- cosine_similarity: 0.86074
- same_city: 1

Profile text sent to labeler:

```text
Candidate type: investor

Startup profile:
- Name: Synthetic Venture 0109
- Sector: Fintech
- Stage: idea
- Location: Karachi
- Business model: Marketplace commission on completed orders
- Traction level: none (Pre-launch product with no active customers yet.)
- Customers: 0
- Monthly revenue (PKR): none
- Team size: 1
- Registered (SECP or NTN): no
- Verified: yes
- Needed skills: accounting, risk analytics, postgresql
- Funding need (PKR): 900000.0 to 3900000.0
- Summary: Synthetic Fintech startup at idea stage in Karachi with a team of 1, seeking skills in accounting, risk analytics, postgresql.

Candidate profile:
- Sector: B2B SaaS
- Preferred stages: mvp, growth
- Skills: postgresql, python
- Availability: open (open: yes)
- Location: Karachi
- Verified: yes
- Summary: Investor in Karachi backing B2B SaaS startups at mvp, growth stages.
- Ticket range (PKR): 2000000.0 to 20000000.0

Pre-computed facts (correct, do not recompute):
- Same sector: no
- Candidate preferred stages include the startup stage: no
- Shared skills: postgresql
- Same city: yes
- Ticket range vs funding need: fits
```

### S0109__I0030

- Primary grade: 0 | Reason: No sector match and no shared skills.
- Second grade: 1 | Reason: No sector match but candidate preferred stages include the startup stage

Key factors:
- sector_fit: 0.0
- stage_fit: 1.0
- skill_overlap: 0.0
- availability_fit: 1.0
- ticket_fit: 1.0
- cosine_similarity: 0.880366
- same_city: 1

Profile text sent to labeler:

```text
Candidate type: investor

Startup profile:
- Name: Synthetic Venture 0109
- Sector: Fintech
- Stage: idea
- Location: Karachi
- Business model: Marketplace commission on completed orders
- Traction level: none (Pre-launch product with no active customers yet.)
- Customers: 0
- Monthly revenue (PKR): none
- Team size: 1
- Registered (SECP or NTN): no
- Verified: yes
- Needed skills: accounting, risk analytics, postgresql
- Funding need (PKR): 900000.0 to 3900000.0
- Summary: Synthetic Fintech startup at idea stage in Karachi with a team of 1, seeking skills in accounting, risk analytics, postgresql.

Candidate profile:
- Sector: Healthtech
- Preferred stages: idea, mvp, growth
- Skills: product ops, react, python
- Availability: open (open: yes)
- Location: Karachi
- Verified: yes
- Summary: Investor in Karachi backing Healthtech startups at idea, mvp, growth stages.
- Ticket range (PKR): 500000.0 to 5000000.0

Pre-computed facts (correct, do not recompute):
- Same sector: no
- Candidate preferred stages include the startup stage: yes
- Shared skills: none
- Same city: yes
- Ticket range vs funding need: fits
```
