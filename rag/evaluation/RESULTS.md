# Compliance RAG Evaluation Results

Retrieval run date: 2026-11-20

Retrieval run commit hash: 7bb229ce5e7f95c71d9123922fd017240e677417

Retrieval run working tree clean: false

End-to-end runs: development and held-out test split, 2026-11-28. The test split was run once at commit 6efe83d with a clean working tree.

## Evaluation Splits

- Development split: 12 questions (9 answerable, 3 out of scope)
- Test split: 14 questions (9 answerable, 5 out of scope)
- Total question count: 26 questions

## Pre-Registered Primary Configuration

- Model: intfloat/multilingual-e5-base
- Method: Hybrid retrieval (BM25 + Dense RRF with k=60, top 5)
- Refusal gate threshold: 0.8428 (E5 dense top-1 cosine similarity)
- Generator model: gemini-3.1-flash-lite (temperature 0.0, used for all end-to-end runs)
- Prompts: compliance-answer-v2, compliance-grounding-v1

## Retrieval Evaluation Summary

| Model | Retriever | Split | Answerable (N) | Recall@5 Hits | Recall@5 (%) | MRR | Wilson 95% CI |
| --- | --- | --- | --- | --- | --- | --- | --- |
| intfloat/multilingual-e5-base | bm25 | dev | 9 | 8 | 8/9 (88.9%) | 0.8333 | [0.565, 0.980] |
| intfloat/multilingual-e5-base | dense | dev | 9 | 6 | 6/9 (66.7%) | 0.6667 | [0.354, 0.879] |
| intfloat/multilingual-e5-base | hybrid | dev | 9 | 8 | 8/9 (88.9%) | 0.7407 | [0.565, 0.980] |
| sentence-transformers/paraphrase-multilingual-mpnet-base-v2 | bm25 | dev | 9 | 6 | 6/9 (66.7%) | 0.6667 | [0.354, 0.879] |
| sentence-transformers/paraphrase-multilingual-mpnet-base-v2 | dense | dev | 9 | 7 | 7/9 (77.8%) | 0.5926 | [0.453, 0.937] |
| sentence-transformers/paraphrase-multilingual-mpnet-base-v2 | hybrid | dev | 9 | 8 | 8/9 (88.9%) | 0.6556 | [0.565, 0.980] |
| intfloat/multilingual-e5-base | bm25 | test | 9 | 7 | 7/9 (77.8%) | 0.5093 | [0.453, 0.937] |
| intfloat/multilingual-e5-base | dense | test | 9 | 8 | 8/9 (88.9%) | 0.6019 | [0.565, 0.980] |
| intfloat/multilingual-e5-base | hybrid | test | 9 | 9 | 9/9 (100.0%) | 0.7130 | [0.701, 1.000] |
| sentence-transformers/paraphrase-multilingual-mpnet-base-v2 | bm25 | test | 9 | 8 | 8/9 (88.9%) | 0.4389 | [0.565, 0.980] |
| sentence-transformers/paraphrase-multilingual-mpnet-base-v2 | dense | test | 9 | 8 | 8/9 (88.9%) | 0.6889 | [0.565, 0.980] |
| sentence-transformers/paraphrase-multilingual-mpnet-base-v2 | hybrid | test | 9 | 8 | 8/9 (88.9%) | 0.6667 | [0.565, 0.980] |

Test split retrieval status: Completed.

## Refusal Threshold Tuning (Dev Split, N=3 Out-of-Scope)

| model_id | retriever | tuned_threshold | abstention_precision | abstention_recall | refusal_rate_on_answerable | middle_of_tied_range | tied_range_min | tied_range_max | abstention_precision_at_0.4 | abstention_recall_at_0.4 | refusal_rate_on_answerable_at_0.4 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| intfloat/multilingual-e5-base | bm25 | 0.526903 |  |  |  |  |  |  | n/a | 0.0 | 0.0 |
| intfloat/multilingual-e5-base | dense | 0.842846 |  |  |  |  |  |  | n/a | 0.0 | 0.0 |
| intfloat/multilingual-e5-base | hybrid | 0.745968 |  |  |  |  |  |  | n/a | 0.0 | 0.0 |
| sentence-transformers/paraphrase-multilingual-mpnet-base-v2 | bm25 | 0.483092 |  |  |  |  |  |  | 0.0 | 0.0 | 0.111111 |
| sentence-transformers/paraphrase-multilingual-mpnet-base-v2 | dense | 0.532562 |  |  |  |  |  |  | n/a | 0.0 | 0.0 |
| sentence-transformers/paraphrase-multilingual-mpnet-base-v2 | hybrid | 0.968865 |  |  |  |  |  |  | n/a | 0.0 | 0.0 |

## End-to-End Evaluation versus No-Retrieval Baseline (Development Split)

| System | Questions (N) | Refused | Answered | Citation Correct | Unsupported Claim | Date Correct | Median/P95 Latency (ms) |
| --- | --- | --- | --- | --- | --- | --- | --- |
| full_pipeline | 12 | 6/12 (50.0%) | 6/12 (50.0%) | 6/12 (50.0%) | 0/12 (0.0%) | pending | 2604 / 62678 |
| no_retrieval_baseline | 12 | 12/12 (100.0%) | 0/12 (0.0%) | pending | pending | pending | 1958 / 12622 |

### End-to-End Detailed Records (Development Split)

| id | system | answer_text | cited_chunk_ids | refused | rule_check_result | validator_result | latency_ms | citation_correct | unsupported_claim | date_correct | failure_cause | status |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| q001 | full_pipeline | The SECP fee for the registration of a company with a nominal share capital not exceeding Rs. 100,000 when documents are filed in physical form is Rs. 12,100, effective from April 20, 2026. | Seventh Schedule, fees from 20 Apr 2026 (SECP).pdf:1:0 | TRUE | unsupported_number_or_date | not_run | 18307 |  |  |  | unsupported_number_or_date | abstained |
| q001 | no_retrieval_baseline | The provided evidence does not contain information regarding the SECP fee for registering a company with nominal share capital not exceeding Rs. 100,000 when documents are filed in physical form. |  | TRUE | no_context | no_context | 3362 |  |  |  | model_abstained | abstained |
| q005 | full_pipeline | The provided evidence does not contain the text of the Income Tax Ordinance, 2001 itself, and therefore does not provide the definition of a startup as defined within that specific Ordinance. While the SECP position paper mentions that Section 2(1)(67A) was introduced to define a startup, this information is not sourced from the Income Tax Ordinance, 2001 text provided in the evidence. |  | TRUE | not_run | not_run | 2245 |  |  |  | model_abstained | abstained |
| q005 | no_retrieval_baseline | The provided evidence does not contain information regarding the definition of a startup under the Income Tax Ordinance 2001. |  | TRUE | no_context | no_context | 28954 |  |  |  | model_abstained | abstained |
| q009 | full_pipeline | I do not have a supported answer in the indexed corpus. |  | TRUE | refused_at_gate | refused_at_gate | 12 |  |  |  | low_similarity_gate | abstained |
| q009 | no_retrieval_baseline | null |  | TRUE | no_context | no_context | 12622 |  |  |  | model_abstained | abstained |
| q012 | full_pipeline | I do not have a supported answer in the indexed corpus. |  | TRUE | refused_at_gate | refused_at_gate | 10 |  |  |  | low_similarity_gate | abstained |
| q012 | no_retrieval_baseline | I am unable to provide the documents required by PSEB to register a new company as no evidence was provided to support this request. |  | TRUE | no_context | no_context | 2400 |  |  |  | model_abstained | abstained |
| q016 | full_pipeline | I do not have a supported answer in the indexed corpus. |  | TRUE | refused_at_gate | refused_at_gate | 11 |  |  |  | low_similarity_gate | abstained |
| q016 | no_retrieval_baseline | The provided evidence does not contain information regarding the duties of directors of a public company under the Companies Act. |  | TRUE | no_context | no_context | 1000 |  |  |  | model_abstained | abstained |
| q017 | full_pipeline | I do not have a supported answer in the indexed corpus. |  | TRUE | refused_at_gate | refused_at_gate | 10 |  |  |  | low_similarity_gate | abstained |
| q017 | no_retrieval_baseline | The provided evidence does not contain information regarding the customs duty on imported laptops. |  | TRUE | no_context | no_context | 6600 |  |  |  | model_abstained | abstained |
| q022 | full_pipeline | The application fee for the SECP regulatory sandbox is Rs. 5000/-. | Regulatory Sandbox Guidelines 2019 (SECP).pdf:3:3 | FALSE | passed | passed | 2028 | true | false |  |  | answered |
| q022 | no_retrieval_baseline | The provided evidence does not contain information regarding an application fee for the SECP regulatory sandbox. |  | TRUE | no_context | no_context | 1374 |  |  |  | model_abstained | abstained |
| q023 | full_pipeline | The SECP reviews and evaluates regulatory sandbox applications within forty-five (45) working days after the initial screening. | Regulatory Sandbox Guidelines 2019 (SECP).pdf:6:5 | FALSE | passed | passed | 73650 | true | false |  |  | answered |
| q023 | no_retrieval_baseline | The provided evidence does not contain information regarding the duration of the SECP's review process for regulatory sandbox applications. |  | TRUE | no_context | no_context | 1082 |  |  |  | model_abstained | abstained |
| q024 | full_pipeline | An applicant may apply for the regulatory sandbox in one or more of the following categories: (i) Innovative product development and/or distribution, (ii) Alternate financial intermediation platform (e.g., person to person lending), (iii) Crowdfunding (equity, debt, donation, rewards), (iv) Digital Assets, (v) Innovative insurance underwriting, (vi) Insurance policy servicing, (vii) Alternate risk transfer mechanisms, (viii) Financial/robotic advisory, (ix) Claims adjudication and payments, (x) Artificial Intelligence, or (xi) any other category as the Commission may deem fit. Additionally, an applicant may request to test in a new category altogether. | Regulatory Sandbox Guidelines 2019 (SECP).pdf:4:4 | FALSE | passed | passed | 23679 | true | false |  |  | answered |
| q024 | no_retrieval_baseline | The provided evidence does not contain information regarding the categories under which an applicant can apply for the sandbox. |  | TRUE | no_context | no_context | 995 |  |  |  | model_abstained | abstained |
| q025 | full_pipeline | To e-enroll yourself on Iris to obtain a password and PIN, follow these steps: 1. Access the Iris login screen at https://iris.fbr.gov.pk/infosys/public/txplogin.xhtml. 2. Click the "E-Enrollment" button located under the login dialog. 3. Enter the required data in all fields and enter the captcha in the "Enter Captcha" field. 4. Click the "Submit" button. 5. Enter the verification codes received via email and your cell number in the relevant fields. 6. Click the "Submit" button again. You will then receive your password and PIN via email and your cell number. | Iris FAQs (FBR).pdf:2:1 | FALSE | passed | passed | 62678 | true | false |  |  | answered |
| q025 | no_retrieval_baseline | The provided evidence does not contain information regarding how to e-enroll on Iris to obtain a password and PIN. |  | TRUE | no_context | no_context | 1283 |  |  |  | model_abstained | abstained |
| q026 | full_pipeline | To reset a forgotten Iris password, follow these steps: access the Iris log-in screen at https://iris.fbr.gov.pk/infosys/public/txplogin.xhtml, click the "Forgot Password" link in the log-in dialog, enter the required data and the captcha in the "Enter Captcha" field, and click "Submit." A six-digit code will be sent to your registered cell number and email. Finally, enter these codes into the "SMS-Code" and "Email Code" fields and click the "Verify" button. | Iris FAQs (FBR).pdf:2:1 | FALSE | passed | passed | 4553 | true | false |  |  | answered |
| q026 | no_retrieval_baseline | The provided evidence does not contain information regarding how to reset a forgotten Iris password. |  | TRUE | no_context | no_context | 1515 |  |  |  | model_abstained | abstained |
| q027 | full_pipeline | To file an application for an extension in the date for filing a return of income on Iris, follow these steps: 1. Click "Declaration" on the horizontal bar menu at the top of the screen. 2. Under the "Extension Applications" menu, click "For filing Return." 3. In the interface that opens, click the "Period" button on the right. 4. In the dialog box, enter the relevant tax year for "Tax Period" and click "Search." 5. Click "select" against the dates that appear in the box. 6. Under the "Contents" tab, type your application in the text box. 7. Click the "Submit" button on the horizontal bar menu at the top of the screen. 8. You may click the "Print" button on the horizontal bar menu to get a print of the application. The Commissioner's order regarding the application will be available in your Iris "Inbox." | Iris FAQs (FBR).pdf:6:5 | FALSE | passed | passed | 2964 | true | false |  |  | answered |
| q027 | no_retrieval_baseline | The provided evidence does not contain information regarding the process for filing an application for an extension of the date for filing a return of income. |  | TRUE | no_context | no_context | 3372 |  |  |  | model_abstained | abstained |

## End-to-End Evaluation versus No-Retrieval Baseline (Held-Out Test Split)

| System | Questions (N) | Refused | Answered | Citation Correct | Unsupported Claim | Date Correct | Median/P95 Latency (ms) |
| --- | --- | --- | --- | --- | --- | --- | --- |
| full_pipeline | 14 | 8/14 (57.1%) | 6/14 (42.9%) | 4/14 (28.6%) | 2/14 (14.3%) | pending | 5764 / 13835 |
| no_retrieval_baseline | 14 | 14/14 (100.0%) | 0/14 (0.0%) | pending | pending | pending | 2628 / 39541 |

### End-to-End Detailed Records (Held-Out Test Split)

| id | system | answer_text | cited_chunk_ids | refused | rule_check_result | validator_result | latency_ms | citation_correct | unsupported_claim | date_correct | failure_cause | status |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| q002 | full_pipeline | For filing, registering, or recording a document notifying particulars relating to a mortgage or charge, the fee is 11,000 if submitted electronically. | Seventh Schedule, fees from 20 Apr 2026 (SECP).pdf:2:2 | false | passed | passed | 33321 | true | false |  |  | answered |
| q002 | no_retrieval_baseline | The provided evidence does not contain information regarding the specific fee for filing a document notifying particulars of a mortgage or charge when submitted electronically. |  | true | no_context | no_context | 859 |  |  |  | model_abstained | abstained |
| q003 | full_pipeline | The maximum SECP fee for the incorporation of a company under the Fast Track Registration Services (FTRS) is Rs. 20,000 for electronic filing. | Seventh Schedule, fees from 20 Apr 2026 (SECP).pdf:12:13 | false | passed | passed | 5546 | false | true |  |  | answered |
| q003 | no_retrieval_baseline | The provided evidence does not contain information regarding the maximum SECP fee for incorporation through the Fast Track Registration Service. |  | true | no_context | no_context | 65273 |  |  |  | model_abstained | abstained |
| q004 | full_pipeline | I do not have a supported answer in the indexed corpus. |  | true | refused_at_gate | refused_at_gate | 11 |  |  |  | low_similarity_gate | abstained |
| q004 | no_retrieval_baseline |  |  | true | no_context | no_context | 947 |  |  |  | model_abstained | abstained |
| q006 | full_pipeline | Under the Income Tax Ordinance, 2001 (as amended to June 30, 2026), the tax deducted under section 154A is a final tax on the income arising from the specified transactions, provided that the taxpayer fulfills the conditions of filing a return, filing withholding tax statements (if required), filing sales tax returns (if required, with an exception for certain IT exporters), and not claiming credit for foreign taxes paid. However, the Finance Act, 2026 (effective July 1, 2026) specifies that the tax deducted under this section shall be a minimum tax for a resident person and a final tax for a non-resident person without a permanent establishment in Pakistan. Additionally, the provisions for final taxation do not apply to a person who does not fulfill the specified conditions or who opts not to be subject to final taxation. | Income Tax Ordinance 2001, amended to 30 Jun 2026 (FBR).pdf:356:2;Finance Act 2026, gazette of 26 Jun 2026.pdf:42:13 | true | unsupported_number_or_date | not_run | 5981 |  |  |  | unsupported_number_or_date | abstained |
| q006 | no_retrieval_baseline | The provided evidence does not contain information regarding tax deduction under section 154A on export of services proceeds or whether such tax is considered a final tax. |  | true | no_context | no_context | 895 |  |  |  | model_abstained | abstained |
| q007 | full_pipeline | Under Division IVA of Part III of the First Schedule, the tax rates for the export of services are 0.25% of proceeds for export proceeds of computer software, IT services, or IT-enabled services by persons registered with the Pakistan Software Export Board (applicable for tax years 2024 through 2029), and 1% of proceeds in any other case. | Income Tax Ordinance 2001, amended to 30 Jun 2026 (FBR).pdf:566:3 | true | passed | validation_failed | 8317 |  |  |  | validation_failed | abstained |
| q007 | no_retrieval_baseline | I am unable to provide the tax rate as the provided evidence does not contain information regarding Division IVA of Part III of the First Schedule or tax rates for the export of services. |  | true | no_context | no_context | 973 |  |  |  | model_abstained | abstained |
| q008 | full_pipeline | Business individuals must attach the following documents to their Iris registration application, if applicable: a business letterhead, a paid utility bill of the business premises (not older than 3 months), and evidence of tenancy or ownership of the business premises. | Registration of Individual on Iris, 25 May 2019 (FBR).pdf:5:2 | false | passed | passed | 8809 | true | false |  |  | answered |
| q008 | no_retrieval_baseline | The provided evidence does not contain information regarding the supporting documents required for an Iris registration application. |  | true | no_context | no_context | 802 |  |  |  | model_abstained | abstained |
| q010 | full_pipeline | No, income from the export of IT services is not exempt from income tax in Pakistan. Under Section 154A of the Income Tax Ordinance, 2001, authorized dealers are required to deduct tax from the proceeds of exported IT services at the time of realization. This tax is considered a final tax on the income arising from these transactions, provided specific conditions are met. | Income Tax Ordinance 2001, amended to 30 Jun 2026 (FBR).pdf:356:1;Income Tax Ordinance 2001, amended to 30 Jun 2026 (FBR).pdf:356:2 | false | passed | passed | 13835 | false | true |  |  | answered |
| q010 | no_retrieval_baseline | The provided evidence does not contain information regarding the tax status of income from exports of IT services in Pakistan. |  | true | no_context | no_context | 14072 |  |  |  | model_abstained | abstained |
| q011 | full_pipeline | The Companies Act 2017 extends to the whole of Pakistan. | Companies Act 2017, updated 18 Aug 2022 (SECP).pdf:27:1 | true | missing_effective_date | not_run | 1242 |  |  |  | missing_effective_date | abstained |
| q011 | no_retrieval_baseline |  |  | true | no_context | no_context | 13705 |  |  |  | model_abstained | abstained |
| q013 | full_pipeline | No, a company does not need to apply separately to the FBR for an NTN after incorporation with the SECP. The FBR and SECP have established a one-window facility where, upon company incorporation, the data is automatically forwarded to the FBR. The FBR system then automatically creates an FBR registration application on behalf of the company and registers it within the FBR without requiring the taxpayer to visit FBR offices or its website. | Virtual One Stop Shop circular, 27 Mar 2018 (FBR) - reviewed transcription.txt:1:0 | false | passed | passed | 2099 | true | false |  |  | answered |
| q013 | no_retrieval_baseline |  |  | true | no_context | no_context | 39541 |  |  |  | model_abstained | abstained |
| q014 | full_pipeline | The SECP Regulatory Sandbox serves as a tailored regulatory environment designed for conducting limited-scale, live tests of innovative products, services, processes, or business models in a controlled environment for a limited duration. Its purpose is to assess the viability of these innovations for full-scale launch and to determine a compatible and enabling regulatory environment that supports such innovative solutions. | Regulatory Sandbox Guidelines 2019 (SECP).pdf:3:1 | false | passed | passed | 9342 | true | false |  |  | answered |
| q014 | no_retrieval_baseline | null |  | true | no_context | no_context | 1435 |  |  |  | model_abstained | abstained |
| q015 | full_pipeline | I do not have a supported answer in the indexed corpus. |  | true | refused_at_gate | refused_at_gate | 10 |  |  |  | low_similarity_gate | abstained |
| q015 | no_retrieval_baseline | The provided evidence does not contain information regarding the legal requirements for a startup to register with the Pakistan Software Export Board (PSEB). |  | true | no_context | no_context | 862 |  |  |  | model_abstained | abstained |
| q018 | full_pipeline | I do not have a supported answer in the indexed corpus. |  | true | refused_at_gate | refused_at_gate | 10 |  |  |  | low_similarity_gate | abstained |
| q018 | no_retrieval_baseline | The provided evidence does not contain information regarding the sales tax rate on IT services in Punjab. |  | true | no_context | no_context | 3821 |  |  |  | model_abstained | abstained |
| q019 | full_pipeline | I do not have a supported answer in the indexed corpus. |  | true | refused_at_gate | refused_at_gate | 17 |  |  |  | low_similarity_gate | abstained |
| q019 | no_retrieval_baseline | The provided evidence does not contain information regarding the process for registering a trademark for a startup. |  | true | no_context | no_context | 6568 |  |  |  | model_abstained | abstained |
| q020 | full_pipeline | Whether you should register as a private limited company or an association of persons depends on your specific circumstances, such as the number of members and the nature of your business. Under the Companies Act 2017, any association, partnership, or entity consisting of more than twenty persons formed for the purpose of carrying on a business for gain must be registered as a company, unless it falls under specific exceptions such as certain professional partnerships or joint family businesses. A private company can be formed by two or more persons, or a single person can form a single-member company. The Act provides specific requirements for the memorandum of a company limited by shares, including the requirement to include specific designations like '(Private) Limited' in the name. | Companies Act 2017, updated 18 Aug 2022 (SECP).pdf:43:17;Companies Act 2017, updated 18 Aug 2022 (SECP).pdf:46:22;Companies Act 2017, updated 18 Aug 2022 (SECP).pdf:53:36 | true | missing_effective_date | not_run | 7667 |  |  |  | missing_effective_date | abstained |
| q020 | no_retrieval_baseline | I cannot provide a recommendation on whether you should register your business as a private limited company or an association of persons, as the provided evidence does not contain information regarding the legal structures of businesses or guidance on choosing between them. |  | true | no_context | no_context | 6644 |  |  |  | model_abstained | abstained |

## Refusal and Failure Causes (Full Pipeline)

A cause is listed for every refused question, including correct refusals of out-of-scope questions.

| Split | Cause | Count | Questions |
| --- | --- | --- | --- |
| dev | low_similarity_gate | 4 | q009, q012, q016, q017 |
| dev | model_abstained | 1 | q005 |
| dev | unsupported_number_or_date | 1 | q001 |
| test | low_similarity_gate | 4 | q004, q015, q018, q019 |
| test | missing_effective_date | 2 | q011, q020 |
| test | unsupported_number_or_date | 1 | q006 |
| test | validation_failed | 1 | q007 |

## Notes and Limitations

1. BAAI/bge-m3: Evaluated as missing usable weights in cache; excluded from primary comparison.
2. Development refusal threshold tuning rests on 3 out-of-scope examples; confidence intervals are wide.
3. The test split was executed once under guard conditions and was not used for tuning.
4. Answer labels were assigned by one team member against the cited source text; independent second labeling is pending.
5. date_correct is left blank where an answer states no effective date, so it is not counted.
