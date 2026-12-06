--
-- PostgreSQL database dump
--

\restrict Vk20C0zruRiFw1aeo6AhHtJnGUfmOAWun4BvtcPlnFdjXI957f7YBbv12mTvfGA

-- Dumped from database version 17.12 (Debian 17.12-1.pgdg12+1)
-- Dumped by pg_dump version 17.12 (Debian 17.12-1.pgdg12+1)

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET transaction_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

--
-- Name: vector; Type: EXTENSION; Schema: -; Owner: -
--

CREATE EXTENSION IF NOT EXISTS vector WITH SCHEMA public;


--
-- Name: EXTENSION vector; Type: COMMENT; Schema: -; Owner: 
--

COMMENT ON EXTENSION vector IS 'vector data type and ivfflat and hnsw access methods';


SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: alembic_version; Type: TABLE; Schema: public; Owner: founders_carnet
--

CREATE TABLE public.alembic_version (
    version_num character varying(32) NOT NULL
);


ALTER TABLE public.alembic_version OWNER TO founders_carnet;

--
-- Name: compliance_chunks; Type: TABLE; Schema: public; Owner: founders_carnet
--

CREATE TABLE public.compliance_chunks (
    id integer NOT NULL,
    document_id integer NOT NULL,
    chunk_id character varying(512) NOT NULL,
    page_number integer NOT NULL,
    section character varying(100),
    text text NOT NULL,
    embedding public.vector,
    embedding_model character varying(255),
    heading_path json NOT NULL,
    effective_date character varying(32),
    corpus_version character varying(64),
    CONSTRAINT ck_compliance_chunks_page_number CHECK ((page_number >= 1))
);


ALTER TABLE public.compliance_chunks OWNER TO founders_carnet;

--
-- Name: compliance_chunks_id_seq; Type: SEQUENCE; Schema: public; Owner: founders_carnet
--

CREATE SEQUENCE public.compliance_chunks_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.compliance_chunks_id_seq OWNER TO founders_carnet;

--
-- Name: compliance_chunks_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: founders_carnet
--

ALTER SEQUENCE public.compliance_chunks_id_seq OWNED BY public.compliance_chunks.id;


--
-- Name: compliance_citations; Type: TABLE; Schema: public; Owner: founders_carnet
--

CREATE TABLE public.compliance_citations (
    id integer NOT NULL,
    query_id integer NOT NULL,
    chunk_id integer NOT NULL,
    rank integer NOT NULL,
    CONSTRAINT ck_compliance_citations_rank CHECK ((rank >= 1))
);


ALTER TABLE public.compliance_citations OWNER TO founders_carnet;

--
-- Name: compliance_citations_id_seq; Type: SEQUENCE; Schema: public; Owner: founders_carnet
--

CREATE SEQUENCE public.compliance_citations_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.compliance_citations_id_seq OWNER TO founders_carnet;

--
-- Name: compliance_citations_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: founders_carnet
--

ALTER SEQUENCE public.compliance_citations_id_seq OWNED BY public.compliance_citations.id;


--
-- Name: compliance_documents; Type: TABLE; Schema: public; Owner: founders_carnet
--

CREATE TABLE public.compliance_documents (
    id integer NOT NULL,
    file_name character varying(255) NOT NULL,
    title character varying(255) NOT NULL,
    issuing_body character varying(100) NOT NULL,
    document_type character varying(50) NOT NULL,
    source_url text NOT NULL,
    effective_date character varying(32),
    consolidation_date character varying(32),
    retrieved_at character varying(32),
    content_sha256 character varying(64) NOT NULL,
    scope_note text NOT NULL,
    is_active boolean NOT NULL
);


ALTER TABLE public.compliance_documents OWNER TO founders_carnet;

--
-- Name: compliance_documents_id_seq; Type: SEQUENCE; Schema: public; Owner: founders_carnet
--

CREATE SEQUENCE public.compliance_documents_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.compliance_documents_id_seq OWNER TO founders_carnet;

--
-- Name: compliance_documents_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: founders_carnet
--

ALTER SEQUENCE public.compliance_documents_id_seq OWNED BY public.compliance_documents.id;


--
-- Name: compliance_queries; Type: TABLE; Schema: public; Owner: founders_carnet
--

CREATE TABLE public.compliance_queries (
    id integer NOT NULL,
    user_id integer NOT NULL,
    question text NOT NULL,
    answer_text text,
    outcome character varying(20) NOT NULL,
    abstention_reason character varying(100),
    passage_count integer NOT NULL,
    latency_ms integer NOT NULL,
    prompt_version character varying(100),
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    CONSTRAINT ck_compliance_queries_latency CHECK ((latency_ms >= 0)),
    CONSTRAINT ck_compliance_queries_outcome CHECK (((outcome)::text = ANY ((ARRAY['answered'::character varying, 'abstained'::character varying, 'failed'::character varying])::text[]))),
    CONSTRAINT ck_compliance_queries_passage_count CHECK ((passage_count >= 0))
);


ALTER TABLE public.compliance_queries OWNER TO founders_carnet;

--
-- Name: compliance_queries_id_seq; Type: SEQUENCE; Schema: public; Owner: founders_carnet
--

CREATE SEQUENCE public.compliance_queries_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.compliance_queries_id_seq OWNER TO founders_carnet;

--
-- Name: compliance_queries_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: founders_carnet
--

ALTER SEQUENCE public.compliance_queries_id_seq OWNED BY public.compliance_queries.id;


--
-- Name: consent_records; Type: TABLE; Schema: public; Owner: founders_carnet
--

CREATE TABLE public.consent_records (
    id integer NOT NULL,
    user_id integer NOT NULL,
    consent_type character varying(80) NOT NULL,
    consent_version character varying(80) NOT NULL,
    accepted_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    withdrawn_at timestamp without time zone,
    source character varying(30) NOT NULL
);


ALTER TABLE public.consent_records OWNER TO founders_carnet;

--
-- Name: consent_records_id_seq; Type: SEQUENCE; Schema: public; Owner: founders_carnet
--

CREATE SEQUENCE public.consent_records_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.consent_records_id_seq OWNER TO founders_carnet;

--
-- Name: consent_records_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: founders_carnet
--

ALTER SEQUENCE public.consent_records_id_seq OWNED BY public.consent_records.id;


--
-- Name: contact_messages; Type: TABLE; Schema: public; Owner: founders_carnet
--

CREATE TABLE public.contact_messages (
    id integer NOT NULL,
    name character varying(120) NOT NULL,
    email character varying(254) NOT NULL,
    message text NOT NULL,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


ALTER TABLE public.contact_messages OWNER TO founders_carnet;

--
-- Name: contact_messages_id_seq; Type: SEQUENCE; Schema: public; Owner: founders_carnet
--

CREATE SEQUENCE public.contact_messages_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.contact_messages_id_seq OWNER TO founders_carnet;

--
-- Name: contact_messages_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: founders_carnet
--

ALTER SEQUENCE public.contact_messages_id_seq OWNED BY public.contact_messages.id;


--
-- Name: ecosystem_profiles; Type: TABLE; Schema: public; Owner: founders_carnet
--

CREATE TABLE public.ecosystem_profiles (
    id integer NOT NULL,
    user_id integer NOT NULL,
    sector character varying(100) NOT NULL,
    stages json NOT NULL,
    skills json NOT NULL,
    availability character varying(30) NOT NULL,
    ticket_min double precision,
    ticket_max double precision,
    location character varying(255) NOT NULL,
    summary text NOT NULL,
    consent_version character varying(50) NOT NULL,
    consented_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    is_open boolean DEFAULT true NOT NULL,
    embedding public.vector,
    embedding_model character varying(255),
    updated_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    source_hash character varying(64),
    CONSTRAINT ck_ecosystem_profiles_user_id CHECK ((user_id > 0))
);


ALTER TABLE public.ecosystem_profiles OWNER TO founders_carnet;

--
-- Name: ecosystem_profiles_id_seq; Type: SEQUENCE; Schema: public; Owner: founders_carnet
--

CREATE SEQUENCE public.ecosystem_profiles_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.ecosystem_profiles_id_seq OWNER TO founders_carnet;

--
-- Name: ecosystem_profiles_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: founders_carnet
--

ALTER SEQUENCE public.ecosystem_profiles_id_seq OWNED BY public.ecosystem_profiles.id;


--
-- Name: email_verification_tokens; Type: TABLE; Schema: public; Owner: founders_carnet
--

CREATE TABLE public.email_verification_tokens (
    id integer NOT NULL,
    user_id integer NOT NULL,
    token_hash character varying(64) NOT NULL,
    expires_at timestamp without time zone NOT NULL,
    used_at timestamp without time zone,
    created_at timestamp without time zone NOT NULL
);


ALTER TABLE public.email_verification_tokens OWNER TO founders_carnet;

--
-- Name: email_verification_tokens_id_seq; Type: SEQUENCE; Schema: public; Owner: founders_carnet
--

CREATE SEQUENCE public.email_verification_tokens_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.email_verification_tokens_id_seq OWNER TO founders_carnet;

--
-- Name: email_verification_tokens_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: founders_carnet
--

ALTER SEQUENCE public.email_verification_tokens_id_seq OWNED BY public.email_verification_tokens.id;


--
-- Name: email_verification_codes; Type: TABLE; Schema: public; Owner: founders_carnet
--

CREATE TABLE public.email_verification_codes (
    id integer NOT NULL,
    user_id integer NOT NULL,
    code_hash character varying(64) NOT NULL,
    expires_at timestamp without time zone NOT NULL,
    attempts integer DEFAULT 0 NOT NULL,
    consumed_at timestamp without time zone,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


ALTER TABLE public.email_verification_codes OWNER TO founders_carnet;

CREATE SEQUENCE public.email_verification_codes_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

ALTER SEQUENCE public.email_verification_codes_id_seq OWNER TO founders_carnet;
ALTER SEQUENCE public.email_verification_codes_id_seq OWNED BY public.email_verification_codes.id;
CREATE INDEX ix_email_verification_codes_user_id ON public.email_verification_codes USING btree (user_id);


--
-- Name: founder_profiles; Type: TABLE; Schema: public; Owner: founders_carnet
--

CREATE TABLE public.founder_profiles (
    id integer NOT NULL,
    user_id integer NOT NULL,
    bio text,
    location character varying(255),
    consent_version character varying(50) NOT NULL,
    consented_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


ALTER TABLE public.founder_profiles OWNER TO founders_carnet;

--
-- Name: founder_profiles_id_seq; Type: SEQUENCE; Schema: public; Owner: founders_carnet
--

CREATE SEQUENCE public.founder_profiles_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.founder_profiles_id_seq OWNER TO founders_carnet;

--
-- Name: founder_profiles_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: founders_carnet
--

ALTER SEQUENCE public.founder_profiles_id_seq OWNED BY public.founder_profiles.id;


--
-- Name: job_applications; Type: TABLE; Schema: public; Owner: founders_carnet
--

CREATE TABLE public.job_applications (
    id integer NOT NULL,
    job_id integer NOT NULL,
    candidate_user_id integer NOT NULL,
    cover_letter text,
    status character varying(20) DEFAULT 'submitted'::character varying NOT NULL,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT ck_job_applications_status CHECK (((status)::text = ANY ((ARRAY['submitted'::character varying, 'reviewing'::character varying, 'shortlisted'::character varying, 'accepted'::character varying, 'rejected'::character varying, 'withdrawn'::character varying])::text[])))
);


ALTER TABLE public.job_applications OWNER TO founders_carnet;

--
-- Name: job_applications_id_seq; Type: SEQUENCE; Schema: public; Owner: founders_carnet
--

CREATE SEQUENCE public.job_applications_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.job_applications_id_seq OWNER TO founders_carnet;

--
-- Name: job_applications_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: founders_carnet
--

ALTER SEQUENCE public.job_applications_id_seq OWNED BY public.job_applications.id;


--
-- Name: job_listings; Type: TABLE; Schema: public; Owner: founders_carnet
--

CREATE TABLE public.job_listings (
    id integer NOT NULL,
    startup_id integer NOT NULL,
    title character varying(200) NOT NULL,
    description text NOT NULL,
    employment_type character varying(20) NOT NULL,
    location character varying(255) NOT NULL,
    is_remote boolean DEFAULT false NOT NULL,
    status character varying(20) DEFAULT 'open'::character varying NOT NULL,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT ck_job_listings_status CHECK (((status)::text = ANY ((ARRAY['open'::character varying, 'closed'::character varying])::text[]))),
    CONSTRAINT ck_job_listings_type CHECK (((employment_type)::text = ANY ((ARRAY['job'::character varying, 'internship'::character varying])::text[])))
);


ALTER TABLE public.job_listings OWNER TO founders_carnet;

--
-- Name: job_listings_id_seq; Type: SEQUENCE; Schema: public; Owner: founders_carnet
--

CREATE SEQUENCE public.job_listings_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.job_listings_id_seq OWNER TO founders_carnet;

--
-- Name: job_listings_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: founders_carnet
--

ALTER SEQUENCE public.job_listings_id_seq OWNED BY public.job_listings.id;


--
-- Name: job_saves; Type: TABLE; Schema: public; Owner: founders_carnet
--

CREATE TABLE public.job_saves (
    id integer NOT NULL,
    job_id integer NOT NULL,
    user_id integer NOT NULL,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


ALTER TABLE public.job_saves OWNER TO founders_carnet;

--
-- Name: job_saves_id_seq; Type: SEQUENCE; Schema: public; Owner: founders_carnet
--

CREATE SEQUENCE public.job_saves_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.job_saves_id_seq OWNER TO founders_carnet;

--
-- Name: job_saves_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: founders_carnet
--

ALTER SEQUENCE public.job_saves_id_seq OWNED BY public.job_saves.id;


--
-- Name: llm_gateway_call_logs; Type: TABLE; Schema: public; Owner: founders_carnet
--

CREATE TABLE public.llm_gateway_call_logs (
    id integer NOT NULL,
    request_id character varying(36) NOT NULL,
    operation character varying(100) NOT NULL,
    model_name character varying(120) NOT NULL,
    prompt_version character varying(120),
    attempt_number integer NOT NULL,
    queue_position integer DEFAULT 0 NOT NULL,
    passage_count integer DEFAULT 0 NOT NULL,
    approximate_prompt_chars integer DEFAULT 0 NOT NULL,
    cache_hit boolean DEFAULT false NOT NULL,
    outcome character varying(16) NOT NULL,
    failure_category character varying(80),
    elapsed_ms integer DEFAULT 0 NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    CONSTRAINT ck_llm_gateway_call_logs_attempt CHECK ((attempt_number >= 0)),
    CONSTRAINT ck_llm_gateway_call_logs_outcome CHECK (((outcome)::text = ANY ((ARRAY['success'::character varying, 'failure'::character varying, 'cache_hit'::character varying])::text[]))),
    CONSTRAINT ck_llm_gateway_call_logs_queue_position CHECK ((queue_position >= 0))
);


ALTER TABLE public.llm_gateway_call_logs OWNER TO founders_carnet;

--
-- Name: llm_gateway_call_logs_id_seq; Type: SEQUENCE; Schema: public; Owner: founders_carnet
--

CREATE SEQUENCE public.llm_gateway_call_logs_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.llm_gateway_call_logs_id_seq OWNER TO founders_carnet;

--
-- Name: llm_gateway_call_logs_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: founders_carnet
--

ALTER SEQUENCE public.llm_gateway_call_logs_id_seq OWNED BY public.llm_gateway_call_logs.id;


--
-- Name: market_research_reports; Type: TABLE; Schema: public; Owner: founders_carnet
--

CREATE TABLE public.market_research_reports (
    id integer NOT NULL,
    startup_id integer NOT NULL,
    question text NOT NULL,
    status character varying(30) NOT NULL,
    interpretation json,
    evidence json NOT NULL,
    prompt_version character varying(80) NOT NULL,
    model_name character varying(100) NOT NULL,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


ALTER TABLE public.market_research_reports OWNER TO founders_carnet;

--
-- Name: market_research_reports_id_seq; Type: SEQUENCE; Schema: public; Owner: founders_carnet
--

CREATE SEQUENCE public.market_research_reports_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.market_research_reports_id_seq OWNER TO founders_carnet;

--
-- Name: market_research_reports_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: founders_carnet
--

ALTER SEQUENCE public.market_research_reports_id_seq OWNED BY public.market_research_reports.id;


--
-- Name: match_records; Type: TABLE; Schema: public; Owner: founders_carnet
--

CREATE TABLE public.match_records (
    id integer NOT NULL,
    startup_id integer NOT NULL,
    candidate_user_id integer NOT NULL,
    factors json NOT NULL,
    similarity double precision DEFAULT '0'::double precision NOT NULL,
    score double precision NOT NULL,
    founder_accepted boolean DEFAULT false NOT NULL,
    candidate_accepted boolean DEFAULT false NOT NULL,
    updated_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    request_status character varying(20) DEFAULT 'recommended'::character varying NOT NULL,
    requester_user_id integer,
    CONSTRAINT ck_match_records_request_status CHECK (((request_status)::text = ANY ((ARRAY['recommended'::character varying, 'pending'::character varying, 'accepted'::character varying, 'declined'::character varying])::text[]))),
    CONSTRAINT ck_match_records_score CHECK (((score >= (0)::double precision) AND (score <= (1)::double precision)))
);


ALTER TABLE public.match_records OWNER TO founders_carnet;

--
-- Name: match_records_id_seq; Type: SEQUENCE; Schema: public; Owner: founders_carnet
--

CREATE SEQUENCE public.match_records_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.match_records_id_seq OWNER TO founders_carnet;

--
-- Name: match_records_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: founders_carnet
--

ALTER SEQUENCE public.match_records_id_seq OWNED BY public.match_records.id;


--
-- Name: oauth_identities; Type: TABLE; Schema: public; Owner: founders_carnet
--

CREATE TABLE public.oauth_identities (
    id integer NOT NULL,
    user_id integer NOT NULL,
    provider character varying(40) NOT NULL,
    provider_subject character varying(255) NOT NULL,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


ALTER TABLE public.oauth_identities OWNER TO founders_carnet;

--
-- Name: oauth_identities_id_seq; Type: SEQUENCE; Schema: public; Owner: founders_carnet
--

CREATE SEQUENCE public.oauth_identities_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.oauth_identities_id_seq OWNER TO founders_carnet;

--
-- Name: oauth_identities_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: founders_carnet
--

ALTER SEQUENCE public.oauth_identities_id_seq OWNED BY public.oauth_identities.id;


--
-- Name: oauth_login_states; Type: TABLE; Schema: public; Owner: founders_carnet
--

CREATE TABLE public.oauth_login_states (
    id integer NOT NULL,
    provider character varying(40) NOT NULL,
    state_hash character varying(64) NOT NULL,
    expires_at timestamp without time zone NOT NULL,
    used_at timestamp without time zone,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


ALTER TABLE public.oauth_login_states OWNER TO founders_carnet;

--
-- Name: oauth_login_states_id_seq; Type: SEQUENCE; Schema: public; Owner: founders_carnet
--

CREATE SEQUENCE public.oauth_login_states_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.oauth_login_states_id_seq OWNER TO founders_carnet;

--
-- Name: oauth_login_states_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: founders_carnet
--

ALTER SEQUENCE public.oauth_login_states_id_seq OWNED BY public.oauth_login_states.id;


--
-- Name: password_reset_tokens; Type: TABLE; Schema: public; Owner: founders_carnet
--

CREATE TABLE public.password_reset_tokens (
    id integer NOT NULL,
    user_id integer NOT NULL,
    token_hash character varying(64) NOT NULL,
    expires_at timestamp without time zone NOT NULL,
    used_at timestamp without time zone,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


ALTER TABLE public.password_reset_tokens OWNER TO founders_carnet;

--
-- Name: password_reset_tokens_id_seq; Type: SEQUENCE; Schema: public; Owner: founders_carnet
--

CREATE SEQUENCE public.password_reset_tokens_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.password_reset_tokens_id_seq OWNER TO founders_carnet;

--
-- Name: password_reset_tokens_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: founders_carnet
--

ALTER SEQUENCE public.password_reset_tokens_id_seq OWNED BY public.password_reset_tokens.id;


--
-- Name: password_reset_codes; Type: TABLE; Schema: public; Owner: founders_carnet
--

CREATE TABLE public.password_reset_codes (
    id integer NOT NULL,
    user_id integer NOT NULL,
    code_hash character varying(64) NOT NULL,
    expires_at timestamp without time zone NOT NULL,
    attempts integer DEFAULT 0 NOT NULL,
    consumed_at timestamp without time zone,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


ALTER TABLE public.password_reset_codes OWNER TO founders_carnet;

CREATE SEQUENCE public.password_reset_codes_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

ALTER SEQUENCE public.password_reset_codes_id_seq OWNER TO founders_carnet;
ALTER SEQUENCE public.password_reset_codes_id_seq OWNED BY public.password_reset_codes.id;
CREATE INDEX ix_password_reset_codes_user_id ON public.password_reset_codes USING btree (user_id);


--
-- Name: pitch_sessions; Type: TABLE; Schema: public; Owner: founders_carnet
--

CREATE TABLE public.pitch_sessions (
    id integer NOT NULL,
    user_id integer NOT NULL,
    startup_id integer NOT NULL,
    persona character varying(100) NOT NULL,
    status character varying(20) DEFAULT 'active'::character varying NOT NULL,
    scores json,
    rubric_version character varying(50) NOT NULL,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    completed_at timestamp without time zone
);


ALTER TABLE public.pitch_sessions OWNER TO founders_carnet;

--
-- Name: pitch_sessions_id_seq; Type: SEQUENCE; Schema: public; Owner: founders_carnet
--

CREATE SEQUENCE public.pitch_sessions_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.pitch_sessions_id_seq OWNER TO founders_carnet;

--
-- Name: pitch_sessions_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: founders_carnet
--

ALTER SEQUENCE public.pitch_sessions_id_seq OWNED BY public.pitch_sessions.id;


--
-- Name: pitch_turns; Type: TABLE; Schema: public; Owner: founders_carnet
--

CREATE TABLE public.pitch_turns (
    id integer NOT NULL,
    session_id integer NOT NULL,
    turn_number integer NOT NULL,
    speaker character varying(20) NOT NULL,
    content text NOT NULL,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT ck_pitch_turns_turn_number CHECK ((turn_number >= 1))
);


ALTER TABLE public.pitch_turns OWNER TO founders_carnet;

--
-- Name: pitch_turns_id_seq; Type: SEQUENCE; Schema: public; Owner: founders_carnet
--

CREATE SEQUENCE public.pitch_turns_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.pitch_turns_id_seq OWNER TO founders_carnet;

--
-- Name: pitch_turns_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: founders_carnet
--

ALTER SEQUENCE public.pitch_turns_id_seq OWNED BY public.pitch_turns.id;


--
-- Name: profile_reports; Type: TABLE; Schema: public; Owner: founders_carnet
--

CREATE TABLE public.profile_reports (
    id integer NOT NULL,
    reporter_user_id integer NOT NULL,
    target_user_id integer NOT NULL,
    reason character varying(1000) NOT NULL,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    kind character varying(20) DEFAULT 'report'::character varying NOT NULL,
    CONSTRAINT ck_profile_reports_kind CHECK (((kind)::text = ANY ((ARRAY['report'::character varying, 'block'::character varying])::text[])))
);


ALTER TABLE public.profile_reports OWNER TO founders_carnet;

--
-- Name: profile_reports_id_seq; Type: SEQUENCE; Schema: public; Owner: founders_carnet
--

CREATE SEQUENCE public.profile_reports_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.profile_reports_id_seq OWNER TO founders_carnet;

--
-- Name: profile_reports_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: founders_carnet
--

ALTER SEQUENCE public.profile_reports_id_seq OWNED BY public.profile_reports.id;


--
-- Name: profile_verifications; Type: TABLE; Schema: public; Owner: founders_carnet
--

CREATE TABLE public.profile_verifications (
    id integer NOT NULL,
    user_id integer NOT NULL,
    portfolio_url character varying(2048) NOT NULL,
    secp_entity_name character varying(255),
    secp_registration_number character varying(100),
    status character varying(30) NOT NULL,
    score double precision NOT NULL,
    band character varying(20) NOT NULL,
    signals json NOT NULL,
    reason text NOT NULL,
    threshold_version character varying(100) NOT NULL,
    consent_version character varying(80) NOT NULL,
    consented_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    trust_notice_version character varying(80) NOT NULL,
    trust_notice_accepted_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    rescore_locked boolean DEFAULT false NOT NULL,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT ck_profile_verifications_band CHECK (((band)::text = ANY ((ARRAY['high'::character varying, 'review'::character varying, 'low'::character varying])::text[]))),
    CONSTRAINT ck_profile_verifications_score CHECK (((score >= (0)::double precision) AND (score <= (1)::double precision))),
    CONSTRAINT ck_profile_verifications_status CHECK (((status)::text = ANY ((ARRAY['pending_review'::character varying, 'auto_verified'::character varying, 'auto_rejected'::character varying, 'appeal_pending'::character varying, 'verified'::character varying, 'rejected'::character varying, 'blocked'::character varying])::text[])))
);


ALTER TABLE public.profile_verifications OWNER TO founders_carnet;

--
-- Name: profile_verifications_id_seq; Type: SEQUENCE; Schema: public; Owner: founders_carnet
--

CREATE SEQUENCE public.profile_verifications_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.profile_verifications_id_seq OWNER TO founders_carnet;

--
-- Name: profile_verifications_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: founders_carnet
--

ALTER SEQUENCE public.profile_verifications_id_seq OWNED BY public.profile_verifications.id;


--
-- Name: readiness_assessments; Type: TABLE; Schema: public; Owner: founders_carnet
--

CREATE TABLE public.readiness_assessments (
    id integer NOT NULL,
    startup_id integer NOT NULL,
    rubric_version character varying(50) NOT NULL,
    result json NOT NULL,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


ALTER TABLE public.readiness_assessments OWNER TO founders_carnet;

--
-- Name: readiness_assessments_id_seq; Type: SEQUENCE; Schema: public; Owner: founders_carnet
--

CREATE SEQUENCE public.readiness_assessments_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.readiness_assessments_id_seq OWNER TO founders_carnet;

--
-- Name: readiness_assessments_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: founders_carnet
--

ALTER SEQUENCE public.readiness_assessments_id_seq OWNED BY public.readiness_assessments.id;


--
-- Name: resume_optimizations; Type: TABLE; Schema: public; Owner: founders_carnet
--

CREATE TABLE public.resume_optimizations (
    id integer NOT NULL,
    user_id integer NOT NULL,
    storage_key character varying(32) NOT NULL,
    file_sha256 character varying(64) NOT NULL,
    target_role character varying(120) NOT NULL,
    processing_consent_version character varying(80) NOT NULL,
    processing_consented_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    status character varying(30) NOT NULL,
    suggestions json,
    prompt_version character varying(80) NOT NULL,
    model_name character varying(100) NOT NULL,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


ALTER TABLE public.resume_optimizations OWNER TO founders_carnet;

--
-- Name: resume_optimizations_id_seq; Type: SEQUENCE; Schema: public; Owner: founders_carnet
--

CREATE SEQUENCE public.resume_optimizations_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.resume_optimizations_id_seq OWNER TO founders_carnet;

--
-- Name: resume_optimizations_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: founders_carnet
--

ALTER SEQUENCE public.resume_optimizations_id_seq OWNED BY public.resume_optimizations.id;


--
-- Name: startup_verification_requests; Type: TABLE; Schema: public; Owner: founders_carnet
--

CREATE TABLE public.startup_verification_requests (
    id integer NOT NULL,
    startup_id integer NOT NULL,
    status character varying(20) DEFAULT 'pending'::character varying NOT NULL,
    note text NOT NULL,
    reason text,
    reviewed_by_user_id integer,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    reviewed_at timestamp without time zone,
    CONSTRAINT ck_startup_verification_status CHECK (((status)::text = ANY ((ARRAY['pending'::character varying, 'approved'::character varying, 'rejected'::character varying])::text[])))
);


ALTER TABLE public.startup_verification_requests OWNER TO founders_carnet;

--
-- Name: startup_verification_requests_id_seq; Type: SEQUENCE; Schema: public; Owner: founders_carnet
--

CREATE SEQUENCE public.startup_verification_requests_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.startup_verification_requests_id_seq OWNER TO founders_carnet;

--
-- Name: startup_verification_requests_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: founders_carnet
--

ALTER SEQUENCE public.startup_verification_requests_id_seq OWNED BY public.startup_verification_requests.id;


--
-- Name: startups; Type: TABLE; Schema: public; Owner: founders_carnet
--

CREATE TABLE public.startups (
    id integer NOT NULL,
    founder_profile_id integer NOT NULL,
    name character varying(255) NOT NULL,
    description text NOT NULL,
    sector character varying(100) NOT NULL,
    stage character varying(30) NOT NULL,
    location character varying(255) NOT NULL,
    business_model character varying(255) NOT NULL,
    traction_summary text NOT NULL,
    customer_count integer DEFAULT 0 NOT NULL,
    monthly_revenue numeric(14,2),
    skills json NOT NULL,
    funding_need_min numeric(14,2),
    funding_need_max numeric(14,2),
    is_verified boolean DEFAULT false NOT NULL,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    team_size integer DEFAULT 1 NOT NULL,
    is_registered boolean DEFAULT false NOT NULL,
    offered_salary_min numeric(14,2),
    offered_salary_max numeric(14,2),
    work_mode character varying(20),
    CONSTRAINT ck_startups_customer_count CHECK ((customer_count >= 0)),
    CONSTRAINT ck_startups_funding_need_min CHECK (((funding_need_min IS NULL) OR (funding_need_min >= (0)::numeric))),
    CONSTRAINT ck_startups_funding_need_range CHECK (((funding_need_max IS NULL) OR (funding_need_max >= funding_need_min))),
    CONSTRAINT ck_startups_monthly_revenue CHECK (((monthly_revenue IS NULL) OR (monthly_revenue >= (0)::numeric))),
    CONSTRAINT ck_startups_offered_salary_max CHECK (((offered_salary_max IS NULL) OR (offered_salary_max >= (0)::numeric))),
    CONSTRAINT ck_startups_offered_salary_min CHECK (((offered_salary_min IS NULL) OR (offered_salary_min >= (0)::numeric))),
    CONSTRAINT ck_startups_offered_salary_range CHECK (((offered_salary_min IS NULL) OR (offered_salary_max IS NULL) OR (offered_salary_max >= offered_salary_min))),
    CONSTRAINT ck_startups_stage CHECK (((stage)::text = ANY ((ARRAY['idea'::character varying, 'mvp'::character varying, 'growth'::character varying, 'scaling'::character varying])::text[]))),
    CONSTRAINT ck_startups_team_size CHECK (((team_size >= 1) AND (team_size <= 200))),
    CONSTRAINT ck_startups_work_mode CHECK (((work_mode IS NULL) OR ((work_mode)::text = ANY ((ARRAY['onsite'::character varying, 'hybrid'::character varying, 'remote'::character varying])::text[]))))
);


ALTER TABLE public.startups OWNER TO founders_carnet;

--
-- Name: startups_id_seq; Type: SEQUENCE; Schema: public; Owner: founders_carnet
--

CREATE SEQUENCE public.startups_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.startups_id_seq OWNER TO founders_carnet;

--
-- Name: startups_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: founders_carnet
--

ALTER SEQUENCE public.startups_id_seq OWNED BY public.startups.id;


--
-- Name: talent_profiles; Type: TABLE; Schema: public; Owner: founders_carnet
--

CREATE TABLE public.talent_profiles (
    id integer NOT NULL,
    user_id integer NOT NULL,
    github_url character varying(2048),
    consent_version character varying(80) NOT NULL,
    consented_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    headline character varying(150),
    linkedin_url character varying(2048),
    portfolio_url character varying(2048),
    experience json DEFAULT '[]'::json NOT NULL,
    education json DEFAULT '[]'::json NOT NULL,
    expected_salary_min numeric(14,2),
    expected_salary_max numeric(14,2),
    preferred_work_mode character varying(20),
    employment_type character varying(20),
    CONSTRAINT ck_talent_profiles_employment_type CHECK (((employment_type IS NULL) OR ((employment_type)::text = ANY ((ARRAY['full_time'::character varying, 'part_time'::character varying, 'internship'::character varying])::text[])))),
    CONSTRAINT ck_talent_profiles_expected_salary_max CHECK (((expected_salary_max IS NULL) OR (expected_salary_max >= (0)::numeric))),
    CONSTRAINT ck_talent_profiles_expected_salary_min CHECK (((expected_salary_min IS NULL) OR (expected_salary_min >= (0)::numeric))),
    CONSTRAINT ck_talent_profiles_expected_salary_range CHECK (((expected_salary_min IS NULL) OR (expected_salary_max IS NULL) OR (expected_salary_max >= expected_salary_min))),
    CONSTRAINT ck_talent_profiles_preferred_work_mode CHECK (((preferred_work_mode IS NULL) OR ((preferred_work_mode)::text = ANY ((ARRAY['onsite'::character varying, 'hybrid'::character varying, 'remote'::character varying])::text[]))))
);


ALTER TABLE public.talent_profiles OWNER TO founders_carnet;

--
-- Name: talent_profiles_id_seq; Type: SEQUENCE; Schema: public; Owner: founders_carnet
--

CREATE SEQUENCE public.talent_profiles_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.talent_profiles_id_seq OWNER TO founders_carnet;

--
-- Name: talent_profiles_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: founders_carnet
--

ALTER SEQUENCE public.talent_profiles_id_seq OWNED BY public.talent_profiles.id;


--
-- Name: users; Type: TABLE; Schema: public; Owner: founders_carnet
--

CREATE TABLE public.users (
    id integer NOT NULL,
    email character varying(255) NOT NULL,
    full_name character varying(255) NOT NULL,
    hashed_password character varying(255) NOT NULL,
    role character varying(50) DEFAULT 'founder'::character varying NOT NULL,
    is_active boolean DEFAULT true NOT NULL,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    token_version integer DEFAULT 0 NOT NULL,
    deletion_requested_at timestamp without time zone,
    deletion_scheduled_for timestamp without time zone,
    email_verified_at timestamp with time zone
);


ALTER TABLE public.users OWNER TO founders_carnet;

--
-- Name: users_id_seq; Type: SEQUENCE; Schema: public; Owner: founders_carnet
--

CREATE SEQUENCE public.users_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.users_id_seq OWNER TO founders_carnet;

--
-- Name: users_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: founders_carnet
--

ALTER SEQUENCE public.users_id_seq OWNED BY public.users.id;


--
-- Name: verification_appeals; Type: TABLE; Schema: public; Owner: founders_carnet
--

CREATE TABLE public.verification_appeals (
    id integer NOT NULL,
    verification_id integer NOT NULL,
    reason text NOT NULL,
    added_evidence text NOT NULL,
    status character varying(20) DEFAULT 'pending'::character varying NOT NULL,
    decision_reason text,
    reviewed_by integer,
    reviewed_at timestamp without time zone,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    CONSTRAINT ck_verification_appeals_status CHECK (((status)::text = ANY ((ARRAY['pending'::character varying, 'approved'::character varying, 'rejected'::character varying])::text[])))
);


ALTER TABLE public.verification_appeals OWNER TO founders_carnet;

--
-- Name: verification_appeals_id_seq; Type: SEQUENCE; Schema: public; Owner: founders_carnet
--

CREATE SEQUENCE public.verification_appeals_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.verification_appeals_id_seq OWNER TO founders_carnet;

--
-- Name: verification_appeals_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: founders_carnet
--

ALTER SEQUENCE public.verification_appeals_id_seq OWNED BY public.verification_appeals.id;


--
-- Name: verification_decisions; Type: TABLE; Schema: public; Owner: founders_carnet
--

CREATE TABLE public.verification_decisions (
    id integer NOT NULL,
    verification_id integer NOT NULL,
    reviewer_user_id integer,
    decision character varying(30) NOT NULL,
    reason text NOT NULL,
    score double precision NOT NULL,
    band character varying(20) NOT NULL,
    signals json NOT NULL,
    threshold_version character varying(100) NOT NULL,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


ALTER TABLE public.verification_decisions OWNER TO founders_carnet;

--
-- Name: verification_decisions_id_seq; Type: SEQUENCE; Schema: public; Owner: founders_carnet
--

CREATE SEQUENCE public.verification_decisions_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.verification_decisions_id_seq OWNER TO founders_carnet;

--
-- Name: verification_decisions_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: founders_carnet
--

ALTER SEQUENCE public.verification_decisions_id_seq OWNED BY public.verification_decisions.id;


--
-- Name: verification_signals; Type: TABLE; Schema: public; Owner: founders_carnet
--

CREATE TABLE public.verification_signals (
    id integer NOT NULL,
    verification_id integer NOT NULL,
    signal_name character varying(80) NOT NULL,
    input_snapshot json NOT NULL,
    score double precision NOT NULL,
    outcome character varying(80) NOT NULL,
    reason text NOT NULL,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


ALTER TABLE public.verification_signals OWNER TO founders_carnet;

--
-- Name: verification_signals_id_seq; Type: SEQUENCE; Schema: public; Owner: founders_carnet
--

CREATE SEQUENCE public.verification_signals_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.verification_signals_id_seq OWNER TO founders_carnet;

--
-- Name: verification_signals_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: founders_carnet
--

ALTER SEQUENCE public.verification_signals_id_seq OWNED BY public.verification_signals.id;


--
-- Name: compliance_chunks id; Type: DEFAULT; Schema: public; Owner: founders_carnet
--

ALTER TABLE ONLY public.compliance_chunks ALTER COLUMN id SET DEFAULT nextval('public.compliance_chunks_id_seq'::regclass);


--
-- Name: compliance_citations id; Type: DEFAULT; Schema: public; Owner: founders_carnet
--

ALTER TABLE ONLY public.compliance_citations ALTER COLUMN id SET DEFAULT nextval('public.compliance_citations_id_seq'::regclass);


--
-- Name: compliance_documents id; Type: DEFAULT; Schema: public; Owner: founders_carnet
--

ALTER TABLE ONLY public.compliance_documents ALTER COLUMN id SET DEFAULT nextval('public.compliance_documents_id_seq'::regclass);


--
-- Name: compliance_queries id; Type: DEFAULT; Schema: public; Owner: founders_carnet
--

ALTER TABLE ONLY public.compliance_queries ALTER COLUMN id SET DEFAULT nextval('public.compliance_queries_id_seq'::regclass);


--
-- Name: consent_records id; Type: DEFAULT; Schema: public; Owner: founders_carnet
--

ALTER TABLE ONLY public.consent_records ALTER COLUMN id SET DEFAULT nextval('public.consent_records_id_seq'::regclass);


--
-- Name: contact_messages id; Type: DEFAULT; Schema: public; Owner: founders_carnet
--

ALTER TABLE ONLY public.contact_messages ALTER COLUMN id SET DEFAULT nextval('public.contact_messages_id_seq'::regclass);


--
-- Name: ecosystem_profiles id; Type: DEFAULT; Schema: public; Owner: founders_carnet
--

ALTER TABLE ONLY public.ecosystem_profiles ALTER COLUMN id SET DEFAULT nextval('public.ecosystem_profiles_id_seq'::regclass);


--
-- Name: email_verification_tokens id; Type: DEFAULT; Schema: public; Owner: founders_carnet
--

ALTER TABLE ONLY public.email_verification_tokens ALTER COLUMN id SET DEFAULT nextval('public.email_verification_tokens_id_seq'::regclass);


--
-- Name: founder_profiles id; Type: DEFAULT; Schema: public; Owner: founders_carnet
--

ALTER TABLE ONLY public.founder_profiles ALTER COLUMN id SET DEFAULT nextval('public.founder_profiles_id_seq'::regclass);


--
-- Name: job_applications id; Type: DEFAULT; Schema: public; Owner: founders_carnet
--

ALTER TABLE ONLY public.job_applications ALTER COLUMN id SET DEFAULT nextval('public.job_applications_id_seq'::regclass);


--
-- Name: job_listings id; Type: DEFAULT; Schema: public; Owner: founders_carnet
--

ALTER TABLE ONLY public.job_listings ALTER COLUMN id SET DEFAULT nextval('public.job_listings_id_seq'::regclass);


--
-- Name: job_saves id; Type: DEFAULT; Schema: public; Owner: founders_carnet
--

ALTER TABLE ONLY public.job_saves ALTER COLUMN id SET DEFAULT nextval('public.job_saves_id_seq'::regclass);


--
-- Name: llm_gateway_call_logs id; Type: DEFAULT; Schema: public; Owner: founders_carnet
--

ALTER TABLE ONLY public.llm_gateway_call_logs ALTER COLUMN id SET DEFAULT nextval('public.llm_gateway_call_logs_id_seq'::regclass);


--
-- Name: market_research_reports id; Type: DEFAULT; Schema: public; Owner: founders_carnet
--

ALTER TABLE ONLY public.market_research_reports ALTER COLUMN id SET DEFAULT nextval('public.market_research_reports_id_seq'::regclass);


--
-- Name: match_records id; Type: DEFAULT; Schema: public; Owner: founders_carnet
--

ALTER TABLE ONLY public.match_records ALTER COLUMN id SET DEFAULT nextval('public.match_records_id_seq'::regclass);


--
-- Name: oauth_identities id; Type: DEFAULT; Schema: public; Owner: founders_carnet
--

ALTER TABLE ONLY public.oauth_identities ALTER COLUMN id SET DEFAULT nextval('public.oauth_identities_id_seq'::regclass);


--
-- Name: oauth_login_states id; Type: DEFAULT; Schema: public; Owner: founders_carnet
--

ALTER TABLE ONLY public.oauth_login_states ALTER COLUMN id SET DEFAULT nextval('public.oauth_login_states_id_seq'::regclass);


--
-- Name: password_reset_tokens id; Type: DEFAULT; Schema: public; Owner: founders_carnet
--

ALTER TABLE ONLY public.password_reset_tokens ALTER COLUMN id SET DEFAULT nextval('public.password_reset_tokens_id_seq'::regclass);


--
-- Name: pitch_sessions id; Type: DEFAULT; Schema: public; Owner: founders_carnet
--

ALTER TABLE ONLY public.pitch_sessions ALTER COLUMN id SET DEFAULT nextval('public.pitch_sessions_id_seq'::regclass);


--
-- Name: pitch_turns id; Type: DEFAULT; Schema: public; Owner: founders_carnet
--

ALTER TABLE ONLY public.pitch_turns ALTER COLUMN id SET DEFAULT nextval('public.pitch_turns_id_seq'::regclass);


--
-- Name: profile_reports id; Type: DEFAULT; Schema: public; Owner: founders_carnet
--

ALTER TABLE ONLY public.profile_reports ALTER COLUMN id SET DEFAULT nextval('public.profile_reports_id_seq'::regclass);


--
-- Name: profile_verifications id; Type: DEFAULT; Schema: public; Owner: founders_carnet
--

ALTER TABLE ONLY public.profile_verifications ALTER COLUMN id SET DEFAULT nextval('public.profile_verifications_id_seq'::regclass);


--
-- Name: readiness_assessments id; Type: DEFAULT; Schema: public; Owner: founders_carnet
--

ALTER TABLE ONLY public.readiness_assessments ALTER COLUMN id SET DEFAULT nextval('public.readiness_assessments_id_seq'::regclass);


--
-- Name: resume_optimizations id; Type: DEFAULT; Schema: public; Owner: founders_carnet
--

ALTER TABLE ONLY public.resume_optimizations ALTER COLUMN id SET DEFAULT nextval('public.resume_optimizations_id_seq'::regclass);


--
-- Name: startup_verification_requests id; Type: DEFAULT; Schema: public; Owner: founders_carnet
--

ALTER TABLE ONLY public.startup_verification_requests ALTER COLUMN id SET DEFAULT nextval('public.startup_verification_requests_id_seq'::regclass);


--
-- Name: startups id; Type: DEFAULT; Schema: public; Owner: founders_carnet
--

ALTER TABLE ONLY public.startups ALTER COLUMN id SET DEFAULT nextval('public.startups_id_seq'::regclass);


--
-- Name: talent_profiles id; Type: DEFAULT; Schema: public; Owner: founders_carnet
--

ALTER TABLE ONLY public.talent_profiles ALTER COLUMN id SET DEFAULT nextval('public.talent_profiles_id_seq'::regclass);


--
-- Name: users id; Type: DEFAULT; Schema: public; Owner: founders_carnet
--

ALTER TABLE ONLY public.users ALTER COLUMN id SET DEFAULT nextval('public.users_id_seq'::regclass);


--
-- Name: verification_appeals id; Type: DEFAULT; Schema: public; Owner: founders_carnet
--

ALTER TABLE ONLY public.verification_appeals ALTER COLUMN id SET DEFAULT nextval('public.verification_appeals_id_seq'::regclass);


--
-- Name: verification_decisions id; Type: DEFAULT; Schema: public; Owner: founders_carnet
--

ALTER TABLE ONLY public.verification_decisions ALTER COLUMN id SET DEFAULT nextval('public.verification_decisions_id_seq'::regclass);


--
-- Name: verification_signals id; Type: DEFAULT; Schema: public; Owner: founders_carnet
--

ALTER TABLE ONLY public.verification_signals ALTER COLUMN id SET DEFAULT nextval('public.verification_signals_id_seq'::regclass);


--
-- Name: alembic_version alembic_version_pkc; Type: CONSTRAINT; Schema: public; Owner: founders_carnet
--

ALTER TABLE ONLY public.alembic_version
    ADD CONSTRAINT alembic_version_pkc PRIMARY KEY (version_num);


--
-- Name: compliance_chunks compliance_chunks_pkey; Type: CONSTRAINT; Schema: public; Owner: founders_carnet
--

ALTER TABLE ONLY public.compliance_chunks
    ADD CONSTRAINT compliance_chunks_pkey PRIMARY KEY (id);


--
-- Name: compliance_citations compliance_citations_pkey; Type: CONSTRAINT; Schema: public; Owner: founders_carnet
--

ALTER TABLE ONLY public.compliance_citations
    ADD CONSTRAINT compliance_citations_pkey PRIMARY KEY (id);


--
-- Name: compliance_documents compliance_documents_pkey; Type: CONSTRAINT; Schema: public; Owner: founders_carnet
--

ALTER TABLE ONLY public.compliance_documents
    ADD CONSTRAINT compliance_documents_pkey PRIMARY KEY (id);


--
-- Name: compliance_queries compliance_queries_pkey; Type: CONSTRAINT; Schema: public; Owner: founders_carnet
--

ALTER TABLE ONLY public.compliance_queries
    ADD CONSTRAINT compliance_queries_pkey PRIMARY KEY (id);


--
-- Name: consent_records consent_records_pkey; Type: CONSTRAINT; Schema: public; Owner: founders_carnet
--

ALTER TABLE ONLY public.consent_records
    ADD CONSTRAINT consent_records_pkey PRIMARY KEY (id);


--
-- Name: contact_messages contact_messages_pkey; Type: CONSTRAINT; Schema: public; Owner: founders_carnet
--

ALTER TABLE ONLY public.contact_messages
    ADD CONSTRAINT contact_messages_pkey PRIMARY KEY (id);


--
-- Name: ecosystem_profiles ecosystem_profiles_pkey; Type: CONSTRAINT; Schema: public; Owner: founders_carnet
--

ALTER TABLE ONLY public.ecosystem_profiles
    ADD CONSTRAINT ecosystem_profiles_pkey PRIMARY KEY (id);


--
-- Name: ecosystem_profiles ecosystem_profiles_user_id_key; Type: CONSTRAINT; Schema: public; Owner: founders_carnet
--

ALTER TABLE ONLY public.ecosystem_profiles
    ADD CONSTRAINT ecosystem_profiles_user_id_key UNIQUE (user_id);


--
-- Name: email_verification_tokens email_verification_tokens_pkey; Type: CONSTRAINT; Schema: public; Owner: founders_carnet
--

ALTER TABLE ONLY public.email_verification_tokens
    ADD CONSTRAINT email_verification_tokens_pkey PRIMARY KEY (id);


--
-- Name: founder_profiles founder_profiles_pkey; Type: CONSTRAINT; Schema: public; Owner: founders_carnet
--

ALTER TABLE ONLY public.founder_profiles
    ADD CONSTRAINT founder_profiles_pkey PRIMARY KEY (id);


--
-- Name: founder_profiles founder_profiles_user_id_key; Type: CONSTRAINT; Schema: public; Owner: founders_carnet
--

ALTER TABLE ONLY public.founder_profiles
    ADD CONSTRAINT founder_profiles_user_id_key UNIQUE (user_id);


--
-- Name: job_applications job_applications_pkey; Type: CONSTRAINT; Schema: public; Owner: founders_carnet
--

ALTER TABLE ONLY public.job_applications
    ADD CONSTRAINT job_applications_pkey PRIMARY KEY (id);


--
-- Name: job_listings job_listings_pkey; Type: CONSTRAINT; Schema: public; Owner: founders_carnet
--

ALTER TABLE ONLY public.job_listings
    ADD CONSTRAINT job_listings_pkey PRIMARY KEY (id);


--
-- Name: job_saves job_saves_pkey; Type: CONSTRAINT; Schema: public; Owner: founders_carnet
--

ALTER TABLE ONLY public.job_saves
    ADD CONSTRAINT job_saves_pkey PRIMARY KEY (id);


--
-- Name: llm_gateway_call_logs llm_gateway_call_logs_pkey; Type: CONSTRAINT; Schema: public; Owner: founders_carnet
--

ALTER TABLE ONLY public.llm_gateway_call_logs
    ADD CONSTRAINT llm_gateway_call_logs_pkey PRIMARY KEY (id);


--
-- Name: market_research_reports market_research_reports_pkey; Type: CONSTRAINT; Schema: public; Owner: founders_carnet
--

ALTER TABLE ONLY public.market_research_reports
    ADD CONSTRAINT market_research_reports_pkey PRIMARY KEY (id);


--
-- Name: match_records match_records_pkey; Type: CONSTRAINT; Schema: public; Owner: founders_carnet
--

ALTER TABLE ONLY public.match_records
    ADD CONSTRAINT match_records_pkey PRIMARY KEY (id);


--
-- Name: oauth_identities oauth_identities_pkey; Type: CONSTRAINT; Schema: public; Owner: founders_carnet
--

ALTER TABLE ONLY public.oauth_identities
    ADD CONSTRAINT oauth_identities_pkey PRIMARY KEY (id);


--
-- Name: oauth_login_states oauth_login_states_pkey; Type: CONSTRAINT; Schema: public; Owner: founders_carnet
--

ALTER TABLE ONLY public.oauth_login_states
    ADD CONSTRAINT oauth_login_states_pkey PRIMARY KEY (id);


--
-- Name: password_reset_tokens password_reset_tokens_pkey; Type: CONSTRAINT; Schema: public; Owner: founders_carnet
--

ALTER TABLE ONLY public.password_reset_tokens
    ADD CONSTRAINT password_reset_tokens_pkey PRIMARY KEY (id);


--
-- Name: pitch_sessions pitch_sessions_pkey; Type: CONSTRAINT; Schema: public; Owner: founders_carnet
--

ALTER TABLE ONLY public.pitch_sessions
    ADD CONSTRAINT pitch_sessions_pkey PRIMARY KEY (id);


--
-- Name: pitch_turns pitch_turns_pkey; Type: CONSTRAINT; Schema: public; Owner: founders_carnet
--

ALTER TABLE ONLY public.pitch_turns
    ADD CONSTRAINT pitch_turns_pkey PRIMARY KEY (id);


--
-- Name: profile_reports profile_reports_pkey; Type: CONSTRAINT; Schema: public; Owner: founders_carnet
--

ALTER TABLE ONLY public.profile_reports
    ADD CONSTRAINT profile_reports_pkey PRIMARY KEY (id);


--
-- Name: profile_verifications profile_verifications_pkey; Type: CONSTRAINT; Schema: public; Owner: founders_carnet
--

ALTER TABLE ONLY public.profile_verifications
    ADD CONSTRAINT profile_verifications_pkey PRIMARY KEY (id);


--
-- Name: readiness_assessments readiness_assessments_pkey; Type: CONSTRAINT; Schema: public; Owner: founders_carnet
--

ALTER TABLE ONLY public.readiness_assessments
    ADD CONSTRAINT readiness_assessments_pkey PRIMARY KEY (id);


--
-- Name: resume_optimizations resume_optimizations_pkey; Type: CONSTRAINT; Schema: public; Owner: founders_carnet
--

ALTER TABLE ONLY public.resume_optimizations
    ADD CONSTRAINT resume_optimizations_pkey PRIMARY KEY (id);


--
-- Name: startup_verification_requests startup_verification_requests_pkey; Type: CONSTRAINT; Schema: public; Owner: founders_carnet
--

ALTER TABLE ONLY public.startup_verification_requests
    ADD CONSTRAINT startup_verification_requests_pkey PRIMARY KEY (id);


--
-- Name: startups startups_pkey; Type: CONSTRAINT; Schema: public; Owner: founders_carnet
--

ALTER TABLE ONLY public.startups
    ADD CONSTRAINT startups_pkey PRIMARY KEY (id);


--
-- Name: talent_profiles talent_profiles_pkey; Type: CONSTRAINT; Schema: public; Owner: founders_carnet
--

ALTER TABLE ONLY public.talent_profiles
    ADD CONSTRAINT talent_profiles_pkey PRIMARY KEY (id);


--
-- Name: compliance_chunks uq_compliance_chunks_chunk_id; Type: CONSTRAINT; Schema: public; Owner: founders_carnet
--

ALTER TABLE ONLY public.compliance_chunks
    ADD CONSTRAINT uq_compliance_chunks_chunk_id UNIQUE (chunk_id);


--
-- Name: compliance_citations uq_compliance_citations_query_chunk; Type: CONSTRAINT; Schema: public; Owner: founders_carnet
--

ALTER TABLE ONLY public.compliance_citations
    ADD CONSTRAINT uq_compliance_citations_query_chunk UNIQUE (query_id, chunk_id);


--
-- Name: compliance_documents uq_compliance_documents_file_hash; Type: CONSTRAINT; Schema: public; Owner: founders_carnet
--

ALTER TABLE ONLY public.compliance_documents
    ADD CONSTRAINT uq_compliance_documents_file_hash UNIQUE (file_name, content_sha256);


--
-- Name: consent_records uq_consent_records_user_type; Type: CONSTRAINT; Schema: public; Owner: founders_carnet
--

ALTER TABLE ONLY public.consent_records
    ADD CONSTRAINT uq_consent_records_user_type UNIQUE (user_id, consent_type);


--
-- Name: email_verification_tokens uq_email_verification_tokens_hash; Type: CONSTRAINT; Schema: public; Owner: founders_carnet
--

ALTER TABLE ONLY public.email_verification_tokens
    ADD CONSTRAINT uq_email_verification_tokens_hash UNIQUE (token_hash);


--
-- Name: job_applications uq_job_applications_job_candidate; Type: CONSTRAINT; Schema: public; Owner: founders_carnet
--

ALTER TABLE ONLY public.job_applications
    ADD CONSTRAINT uq_job_applications_job_candidate UNIQUE (job_id, candidate_user_id);


--
-- Name: job_saves uq_job_saves_job_user; Type: CONSTRAINT; Schema: public; Owner: founders_carnet
--

ALTER TABLE ONLY public.job_saves
    ADD CONSTRAINT uq_job_saves_job_user UNIQUE (job_id, user_id);


--
-- Name: match_records uq_match_startup_candidate; Type: CONSTRAINT; Schema: public; Owner: founders_carnet
--

ALTER TABLE ONLY public.match_records
    ADD CONSTRAINT uq_match_startup_candidate UNIQUE (startup_id, candidate_user_id);


--
-- Name: oauth_login_states uq_oauth_login_states_hash; Type: CONSTRAINT; Schema: public; Owner: founders_carnet
--

ALTER TABLE ONLY public.oauth_login_states
    ADD CONSTRAINT uq_oauth_login_states_hash UNIQUE (state_hash);


--
-- Name: oauth_identities uq_oauth_provider_subject; Type: CONSTRAINT; Schema: public; Owner: founders_carnet
--

ALTER TABLE ONLY public.oauth_identities
    ADD CONSTRAINT uq_oauth_provider_subject UNIQUE (provider, provider_subject);


--
-- Name: oauth_identities uq_oauth_user_provider; Type: CONSTRAINT; Schema: public; Owner: founders_carnet
--

ALTER TABLE ONLY public.oauth_identities
    ADD CONSTRAINT uq_oauth_user_provider UNIQUE (user_id, provider);


--
-- Name: password_reset_tokens uq_password_reset_tokens_hash; Type: CONSTRAINT; Schema: public; Owner: founders_carnet
--

ALTER TABLE ONLY public.password_reset_tokens
    ADD CONSTRAINT uq_password_reset_tokens_hash UNIQUE (token_hash);


--
-- Name: pitch_turns uq_pitch_session_turn; Type: CONSTRAINT; Schema: public; Owner: founders_carnet
--

ALTER TABLE ONLY public.pitch_turns
    ADD CONSTRAINT uq_pitch_session_turn UNIQUE (session_id, turn_number);


--
-- Name: profile_reports uq_profile_reports_reporter_target; Type: CONSTRAINT; Schema: public; Owner: founders_carnet
--

ALTER TABLE ONLY public.profile_reports
    ADD CONSTRAINT uq_profile_reports_reporter_target UNIQUE (reporter_user_id, target_user_id);


--
-- Name: profile_verifications uq_profile_verifications_user; Type: CONSTRAINT; Schema: public; Owner: founders_carnet
--

ALTER TABLE ONLY public.profile_verifications
    ADD CONSTRAINT uq_profile_verifications_user UNIQUE (user_id);


--
-- Name: resume_optimizations uq_resume_optimizations_storage_key; Type: CONSTRAINT; Schema: public; Owner: founders_carnet
--

ALTER TABLE ONLY public.resume_optimizations
    ADD CONSTRAINT uq_resume_optimizations_storage_key UNIQUE (storage_key);


--
-- Name: talent_profiles uq_talent_profiles_user; Type: CONSTRAINT; Schema: public; Owner: founders_carnet
--

ALTER TABLE ONLY public.talent_profiles
    ADD CONSTRAINT uq_talent_profiles_user UNIQUE (user_id);


--
-- Name: verification_appeals uq_verification_appeals_verification; Type: CONSTRAINT; Schema: public; Owner: founders_carnet
--

ALTER TABLE ONLY public.verification_appeals
    ADD CONSTRAINT uq_verification_appeals_verification UNIQUE (verification_id);


--
-- Name: verification_signals uq_verification_signals_case_name; Type: CONSTRAINT; Schema: public; Owner: founders_carnet
--

ALTER TABLE ONLY public.verification_signals
    ADD CONSTRAINT uq_verification_signals_case_name UNIQUE (verification_id, signal_name);


--
-- Name: users users_pkey; Type: CONSTRAINT; Schema: public; Owner: founders_carnet
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_pkey PRIMARY KEY (id);


--
-- Name: verification_appeals verification_appeals_pkey; Type: CONSTRAINT; Schema: public; Owner: founders_carnet
--

ALTER TABLE ONLY public.verification_appeals
    ADD CONSTRAINT verification_appeals_pkey PRIMARY KEY (id);


--
-- Name: verification_decisions verification_decisions_pkey; Type: CONSTRAINT; Schema: public; Owner: founders_carnet
--

ALTER TABLE ONLY public.verification_decisions
    ADD CONSTRAINT verification_decisions_pkey PRIMARY KEY (id);


--
-- Name: verification_signals verification_signals_pkey; Type: CONSTRAINT; Schema: public; Owner: founders_carnet
--

ALTER TABLE ONLY public.verification_signals
    ADD CONSTRAINT verification_signals_pkey PRIMARY KEY (id);


--
-- Name: ix_compliance_chunks_document_id; Type: INDEX; Schema: public; Owner: founders_carnet
--

CREATE INDEX ix_compliance_chunks_document_id ON public.compliance_chunks USING btree (document_id);


--
-- Name: ix_compliance_documents_active; Type: INDEX; Schema: public; Owner: founders_carnet
--

CREATE INDEX ix_compliance_documents_active ON public.compliance_documents USING btree (is_active);


--
-- Name: ix_compliance_queries_user_id; Type: INDEX; Schema: public; Owner: founders_carnet
--

CREATE INDEX ix_compliance_queries_user_id ON public.compliance_queries USING btree (user_id);


--
-- Name: ix_consent_records_user_type; Type: INDEX; Schema: public; Owner: founders_carnet
--

CREATE INDEX ix_consent_records_user_type ON public.consent_records USING btree (user_id, consent_type);


--
-- Name: ix_contact_messages_created_at; Type: INDEX; Schema: public; Owner: founders_carnet
--

CREATE INDEX ix_contact_messages_created_at ON public.contact_messages USING btree (created_at);


--
-- Name: ix_ecosystem_profiles_open; Type: INDEX; Schema: public; Owner: founders_carnet
--

CREATE INDEX ix_ecosystem_profiles_open ON public.ecosystem_profiles USING btree (is_open);


--
-- Name: ix_email_verification_tokens_expires_at; Type: INDEX; Schema: public; Owner: founders_carnet
--

CREATE INDEX ix_email_verification_tokens_expires_at ON public.email_verification_tokens USING btree (expires_at);


--
-- Name: ix_job_applications_candidate_created; Type: INDEX; Schema: public; Owner: founders_carnet
--

CREATE INDEX ix_job_applications_candidate_created ON public.job_applications USING btree (candidate_user_id, created_at);


--
-- Name: ix_job_applications_job_created; Type: INDEX; Schema: public; Owner: founders_carnet
--

CREATE INDEX ix_job_applications_job_created ON public.job_applications USING btree (job_id, created_at);


--
-- Name: ix_job_listings_startup_id; Type: INDEX; Schema: public; Owner: founders_carnet
--

CREATE INDEX ix_job_listings_startup_id ON public.job_listings USING btree (startup_id);


--
-- Name: ix_job_listings_status_created; Type: INDEX; Schema: public; Owner: founders_carnet
--

CREATE INDEX ix_job_listings_status_created ON public.job_listings USING btree (status, created_at);


--
-- Name: ix_job_saves_user_created; Type: INDEX; Schema: public; Owner: founders_carnet
--

CREATE INDEX ix_job_saves_user_created ON public.job_saves USING btree (user_id, created_at);


--
-- Name: ix_llm_gateway_call_logs_created_at; Type: INDEX; Schema: public; Owner: founders_carnet
--

CREATE INDEX ix_llm_gateway_call_logs_created_at ON public.llm_gateway_call_logs USING btree (created_at);


--
-- Name: ix_llm_gateway_call_logs_request_id; Type: INDEX; Schema: public; Owner: founders_carnet
--

CREATE INDEX ix_llm_gateway_call_logs_request_id ON public.llm_gateway_call_logs USING btree (request_id);


--
-- Name: ix_market_research_startup_created; Type: INDEX; Schema: public; Owner: founders_carnet
--

CREATE INDEX ix_market_research_startup_created ON public.market_research_reports USING btree (startup_id, created_at);


--
-- Name: ix_match_records_startup_id; Type: INDEX; Schema: public; Owner: founders_carnet
--

CREATE INDEX ix_match_records_startup_id ON public.match_records USING btree (startup_id);


--
-- Name: ix_oauth_login_states_provider_expires; Type: INDEX; Schema: public; Owner: founders_carnet
--

CREATE INDEX ix_oauth_login_states_provider_expires ON public.oauth_login_states USING btree (provider, expires_at);


--
-- Name: ix_password_reset_tokens_expires_at; Type: INDEX; Schema: public; Owner: founders_carnet
--

CREATE INDEX ix_password_reset_tokens_expires_at ON public.password_reset_tokens USING btree (expires_at);


--
-- Name: ix_pitch_sessions_user_created; Type: INDEX; Schema: public; Owner: founders_carnet
--

CREATE INDEX ix_pitch_sessions_user_created ON public.pitch_sessions USING btree (user_id, created_at);


--
-- Name: ix_profile_reports_target_created; Type: INDEX; Schema: public; Owner: founders_carnet
--

CREATE INDEX ix_profile_reports_target_created ON public.profile_reports USING btree (target_user_id, created_at);


--
-- Name: ix_profile_verifications_status_created; Type: INDEX; Schema: public; Owner: founders_carnet
--

CREATE INDEX ix_profile_verifications_status_created ON public.profile_verifications USING btree (status, created_at);


--
-- Name: ix_readiness_startup_created; Type: INDEX; Schema: public; Owner: founders_carnet
--

CREATE INDEX ix_readiness_startup_created ON public.readiness_assessments USING btree (startup_id, created_at);


--
-- Name: ix_resume_optimizations_user_created; Type: INDEX; Schema: public; Owner: founders_carnet
--

CREATE INDEX ix_resume_optimizations_user_created ON public.resume_optimizations USING btree (user_id, created_at);


--
-- Name: ix_startup_verification_status_created; Type: INDEX; Schema: public; Owner: founders_carnet
--

CREATE INDEX ix_startup_verification_status_created ON public.startup_verification_requests USING btree (status, created_at);


--
-- Name: ix_startups_founder_profile_id; Type: INDEX; Schema: public; Owner: founders_carnet
--

CREATE INDEX ix_startups_founder_profile_id ON public.startups USING btree (founder_profile_id);


--
-- Name: ix_users_email; Type: INDEX; Schema: public; Owner: founders_carnet
--

CREATE UNIQUE INDEX ix_users_email ON public.users USING btree (email);


--
-- Name: ix_users_id; Type: INDEX; Schema: public; Owner: founders_carnet
--

CREATE INDEX ix_users_id ON public.users USING btree (id);


--
-- Name: ix_verification_appeals_status_created; Type: INDEX; Schema: public; Owner: founders_carnet
--

CREATE INDEX ix_verification_appeals_status_created ON public.verification_appeals USING btree (status, created_at);


--
-- Name: ix_verification_decisions_profile_created; Type: INDEX; Schema: public; Owner: founders_carnet
--

CREATE INDEX ix_verification_decisions_profile_created ON public.verification_decisions USING btree (verification_id, created_at);


--
-- Name: ix_verification_signals_verification_id; Type: INDEX; Schema: public; Owner: founders_carnet
--

CREATE INDEX ix_verification_signals_verification_id ON public.verification_signals USING btree (verification_id);


--
-- Name: uq_compliance_documents_active_file; Type: INDEX; Schema: public; Owner: founders_carnet
--

CREATE UNIQUE INDEX uq_compliance_documents_active_file ON public.compliance_documents USING btree (file_name) WHERE (is_active IS TRUE);


--
-- Name: uq_startup_verification_one_open; Type: INDEX; Schema: public; Owner: founders_carnet
--

CREATE UNIQUE INDEX uq_startup_verification_one_open ON public.startup_verification_requests USING btree (startup_id) WHERE ((status)::text = 'pending'::text);


--
-- Name: compliance_chunks compliance_chunks_document_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: founders_carnet
--

ALTER TABLE ONLY public.compliance_chunks
    ADD CONSTRAINT compliance_chunks_document_id_fkey FOREIGN KEY (document_id) REFERENCES public.compliance_documents(id) ON DELETE CASCADE;


--
-- Name: compliance_citations compliance_citations_chunk_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: founders_carnet
--

ALTER TABLE ONLY public.compliance_citations
    ADD CONSTRAINT compliance_citations_chunk_id_fkey FOREIGN KEY (chunk_id) REFERENCES public.compliance_chunks(id) ON DELETE CASCADE;


--
-- Name: compliance_citations compliance_citations_query_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: founders_carnet
--

ALTER TABLE ONLY public.compliance_citations
    ADD CONSTRAINT compliance_citations_query_id_fkey FOREIGN KEY (query_id) REFERENCES public.compliance_queries(id) ON DELETE CASCADE;


--
-- Name: compliance_queries compliance_queries_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: founders_carnet
--

ALTER TABLE ONLY public.compliance_queries
    ADD CONSTRAINT compliance_queries_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: consent_records consent_records_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: founders_carnet
--

ALTER TABLE ONLY public.consent_records
    ADD CONSTRAINT consent_records_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: ecosystem_profiles ecosystem_profiles_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: founders_carnet
--

ALTER TABLE ONLY public.ecosystem_profiles
    ADD CONSTRAINT ecosystem_profiles_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: email_verification_tokens email_verification_tokens_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: founders_carnet
--

ALTER TABLE ONLY public.email_verification_tokens
    ADD CONSTRAINT email_verification_tokens_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: match_records fk_match_records_requester_user_id_users; Type: FK CONSTRAINT; Schema: public; Owner: founders_carnet
--

ALTER TABLE ONLY public.match_records
    ADD CONSTRAINT fk_match_records_requester_user_id_users FOREIGN KEY (requester_user_id) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: founder_profiles founder_profiles_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: founders_carnet
--

ALTER TABLE ONLY public.founder_profiles
    ADD CONSTRAINT founder_profiles_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: job_applications job_applications_candidate_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: founders_carnet
--

ALTER TABLE ONLY public.job_applications
    ADD CONSTRAINT job_applications_candidate_user_id_fkey FOREIGN KEY (candidate_user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: job_applications job_applications_job_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: founders_carnet
--

ALTER TABLE ONLY public.job_applications
    ADD CONSTRAINT job_applications_job_id_fkey FOREIGN KEY (job_id) REFERENCES public.job_listings(id) ON DELETE CASCADE;


--
-- Name: job_listings job_listings_startup_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: founders_carnet
--

ALTER TABLE ONLY public.job_listings
    ADD CONSTRAINT job_listings_startup_id_fkey FOREIGN KEY (startup_id) REFERENCES public.startups(id) ON DELETE CASCADE;


--
-- Name: job_saves job_saves_job_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: founders_carnet
--

ALTER TABLE ONLY public.job_saves
    ADD CONSTRAINT job_saves_job_id_fkey FOREIGN KEY (job_id) REFERENCES public.job_listings(id) ON DELETE CASCADE;


--
-- Name: job_saves job_saves_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: founders_carnet
--

ALTER TABLE ONLY public.job_saves
    ADD CONSTRAINT job_saves_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: market_research_reports market_research_reports_startup_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: founders_carnet
--

ALTER TABLE ONLY public.market_research_reports
    ADD CONSTRAINT market_research_reports_startup_id_fkey FOREIGN KEY (startup_id) REFERENCES public.startups(id) ON DELETE CASCADE;


--
-- Name: match_records match_records_candidate_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: founders_carnet
--

ALTER TABLE ONLY public.match_records
    ADD CONSTRAINT match_records_candidate_user_id_fkey FOREIGN KEY (candidate_user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: match_records match_records_startup_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: founders_carnet
--

ALTER TABLE ONLY public.match_records
    ADD CONSTRAINT match_records_startup_id_fkey FOREIGN KEY (startup_id) REFERENCES public.startups(id) ON DELETE CASCADE;


--
-- Name: oauth_identities oauth_identities_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: founders_carnet
--

ALTER TABLE ONLY public.oauth_identities
    ADD CONSTRAINT oauth_identities_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: password_reset_tokens password_reset_tokens_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: founders_carnet
--

ALTER TABLE ONLY public.password_reset_tokens
    ADD CONSTRAINT password_reset_tokens_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: pitch_sessions pitch_sessions_startup_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: founders_carnet
--

ALTER TABLE ONLY public.pitch_sessions
    ADD CONSTRAINT pitch_sessions_startup_id_fkey FOREIGN KEY (startup_id) REFERENCES public.startups(id) ON DELETE CASCADE;


--
-- Name: pitch_sessions pitch_sessions_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: founders_carnet
--

ALTER TABLE ONLY public.pitch_sessions
    ADD CONSTRAINT pitch_sessions_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: pitch_turns pitch_turns_session_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: founders_carnet
--

ALTER TABLE ONLY public.pitch_turns
    ADD CONSTRAINT pitch_turns_session_id_fkey FOREIGN KEY (session_id) REFERENCES public.pitch_sessions(id) ON DELETE CASCADE;


--
-- Name: profile_reports profile_reports_reporter_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: founders_carnet
--

ALTER TABLE ONLY public.profile_reports
    ADD CONSTRAINT profile_reports_reporter_user_id_fkey FOREIGN KEY (reporter_user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: profile_reports profile_reports_target_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: founders_carnet
--

ALTER TABLE ONLY public.profile_reports
    ADD CONSTRAINT profile_reports_target_user_id_fkey FOREIGN KEY (target_user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: profile_verifications profile_verifications_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: founders_carnet
--

ALTER TABLE ONLY public.profile_verifications
    ADD CONSTRAINT profile_verifications_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: readiness_assessments readiness_assessments_startup_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: founders_carnet
--

ALTER TABLE ONLY public.readiness_assessments
    ADD CONSTRAINT readiness_assessments_startup_id_fkey FOREIGN KEY (startup_id) REFERENCES public.startups(id) ON DELETE CASCADE;


--
-- Name: resume_optimizations resume_optimizations_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: founders_carnet
--

ALTER TABLE ONLY public.resume_optimizations
    ADD CONSTRAINT resume_optimizations_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: startup_verification_requests startup_verification_requests_reviewed_by_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: founders_carnet
--

ALTER TABLE ONLY public.startup_verification_requests
    ADD CONSTRAINT startup_verification_requests_reviewed_by_user_id_fkey FOREIGN KEY (reviewed_by_user_id) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: startup_verification_requests startup_verification_requests_startup_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: founders_carnet
--

ALTER TABLE ONLY public.startup_verification_requests
    ADD CONSTRAINT startup_verification_requests_startup_id_fkey FOREIGN KEY (startup_id) REFERENCES public.startups(id) ON DELETE CASCADE;


--
-- Name: startups startups_founder_profile_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: founders_carnet
--

ALTER TABLE ONLY public.startups
    ADD CONSTRAINT startups_founder_profile_id_fkey FOREIGN KEY (founder_profile_id) REFERENCES public.founder_profiles(id) ON DELETE CASCADE;


--
-- Name: talent_profiles talent_profiles_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: founders_carnet
--

ALTER TABLE ONLY public.talent_profiles
    ADD CONSTRAINT talent_profiles_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: verification_appeals verification_appeals_reviewed_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: founders_carnet
--

ALTER TABLE ONLY public.verification_appeals
    ADD CONSTRAINT verification_appeals_reviewed_by_fkey FOREIGN KEY (reviewed_by) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: verification_appeals verification_appeals_verification_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: founders_carnet
--

ALTER TABLE ONLY public.verification_appeals
    ADD CONSTRAINT verification_appeals_verification_id_fkey FOREIGN KEY (verification_id) REFERENCES public.profile_verifications(id) ON DELETE CASCADE;


--
-- Name: verification_decisions verification_decisions_reviewer_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: founders_carnet
--

ALTER TABLE ONLY public.verification_decisions
    ADD CONSTRAINT verification_decisions_reviewer_user_id_fkey FOREIGN KEY (reviewer_user_id) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: verification_decisions verification_decisions_verification_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: founders_carnet
--

ALTER TABLE ONLY public.verification_decisions
    ADD CONSTRAINT verification_decisions_verification_id_fkey FOREIGN KEY (verification_id) REFERENCES public.profile_verifications(id) ON DELETE CASCADE;


--
-- Name: verification_signals verification_signals_verification_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: founders_carnet
--

ALTER TABLE ONLY public.verification_signals
    ADD CONSTRAINT verification_signals_verification_id_fkey FOREIGN KEY (verification_id) REFERENCES public.profile_verifications(id) ON DELETE CASCADE;


--
-- PostgreSQL database dump complete
--

\unrestrict Vk20C0zruRiFw1aeo6AhHtJnGUfmOAWun4BvtcPlnFdjXI957f7YBbv12mTvfGA

