CREATE TABLE `activities` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`user_id` text DEFAULT 'local' NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`opportunity_id` integer,
	`company_id` integer,
	`contact_id` integer,
	`type` text NOT NULL,
	`author` text DEFAULT 'system' NOT NULL,
	`at` integer NOT NULL,
	`summary` text NOT NULL,
	`evidence` text,
	`data` text NOT NULL,
	FOREIGN KEY (`opportunity_id`) REFERENCES `opportunities`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`company_id`) REFERENCES `companies`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`contact_id`) REFERENCES `contacts`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `applications` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`user_id` text DEFAULT 'local' NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`opportunity_id` integer NOT NULL,
	`channel` text NOT NULL,
	`contact_id` integer,
	`cv_version_id` integer,
	`sent_at` integer NOT NULL,
	`substate` text DEFAULT 'sent' NOT NULL,
	`ack_evidence` text,
	`ack_at` integer,
	`responded_at` integer,
	`note` text,
	FOREIGN KEY (`opportunity_id`) REFERENCES `opportunities`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`contact_id`) REFERENCES `contacts`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`cv_version_id`) REFERENCES `cv_versions`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `blockers` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`user_id` text DEFAULT 'local' NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`opportunity_id` integer NOT NULL,
	`description` text NOT NULL,
	`kind` text NOT NULL,
	`resolver` text DEFAULT 'me' NOT NULL,
	`next_step` text,
	`rule_id` text,
	`resolved_at` integer,
	`resolution_note` text,
	FOREIGN KEY (`opportunity_id`) REFERENCES `opportunities`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `cases` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`user_id` text DEFAULT 'local' NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`title` text NOT NULL,
	`context` text DEFAULT '' NOT NULL,
	`actions` text DEFAULT '' NOT NULL,
	`result` text DEFAULT '' NOT NULL,
	`skills` text NOT NULL,
	`evidence_url` text
);
--> statement-breakpoint
CREATE TABLE `companies` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`user_id` text DEFAULT 'local' NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`name` text NOT NULL,
	`name_key` text NOT NULL,
	`website` text,
	`careers_url` text,
	`ats` text,
	`board_token` text,
	`industry` text,
	`size` text,
	`is_consultancy` integer DEFAULT false NOT NULL,
	`reputation_rating` integer,
	`reputation_reviews` integer,
	`reputation_source_url` text,
	`reputation_origin` text,
	`notes` text,
	`source` text DEFAULT 'manual' NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `companies_user_name_key_uq` ON `companies` (`user_id`,`name_key`);--> statement-breakpoint
CREATE TABLE `company_lists` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`user_id` text DEFAULT 'local' NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`strategy_id` integer NOT NULL,
	`company_id` integer NOT NULL,
	`list` text NOT NULL,
	`status` text DEFAULT 'accepted' NOT NULL,
	FOREIGN KEY (`strategy_id`) REFERENCES `strategies`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`company_id`) REFERENCES `companies`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `company_lists_strategy_company_uq` ON `company_lists` (`strategy_id`,`company_id`);--> statement-breakpoint
CREATE TABLE `contacts` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`user_id` text DEFAULT 'local' NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`company_id` integer NOT NULL,
	`name` text NOT NULL,
	`role` text,
	`kind` text DEFAULT 'recruiter' NOT NULL,
	`source_url` text,
	`email` text,
	`email_source_url` text,
	`notes` text,
	`last_contact_at` integer,
	FOREIGN KEY (`company_id`) REFERENCES `companies`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `cv_versions` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`user_id` text DEFAULT 'local' NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`label` text NOT NULL,
	`file_name` text,
	`text` text DEFAULT '' NOT NULL,
	`status` text DEFAULT 'allowed' NOT NULL,
	`notes` text
);
--> statement-breakpoint
CREATE TABLE `documents` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`user_id` text DEFAULT 'local' NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`opportunity_id` integer NOT NULL,
	`kind` text NOT NULL,
	`title` text NOT NULL,
	`content` text DEFAULT '' NOT NULL,
	`status` text DEFAULT 'draft' NOT NULL,
	`cv_version_id` integer,
	FOREIGN KEY (`opportunity_id`) REFERENCES `opportunities`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`cv_version_id`) REFERENCES `cv_versions`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `forbidden_phrases` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`user_id` text DEFAULT 'local' NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`phrase` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `offers` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`user_id` text DEFAULT 'local' NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`opportunity_id` integer NOT NULL,
	`salary_usd_month` integer,
	`original_amount` integer,
	`currency` text DEFAULT 'USD' NOT NULL,
	`period` text DEFAULT 'month' NOT NULL,
	`benefits` text,
	`contract_mode` text,
	`deadline` integer,
	`notes` text,
	`decision` text DEFAULT 'pending' NOT NULL,
	FOREIGN KEY (`opportunity_id`) REFERENCES `opportunities`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `offers_opportunity_uq` ON `offers` (`opportunity_id`);--> statement-breakpoint
CREATE TABLE `opportunities` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`user_id` text DEFAULT 'local' NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`company_id` integer NOT NULL,
	`strategy_id` integer,
	`title` text NOT NULL,
	`kind` text DEFAULT 'job' NOT NULL,
	`url` text,
	`normalized_url` text,
	`key` text NOT NULL,
	`source` text DEFAULT 'manual' NOT NULL,
	`external_id` text,
	`description` text,
	`posted_at` integer,
	`verified` integer DEFAULT false NOT NULL,
	`verified_url` text,
	`remote_from_country` text,
	`remote_note` text,
	`contract_modes` text,
	`salary_min` integer,
	`salary_max` integer,
	`salary_currency` text,
	`salary_period` text,
	`salary_type` text,
	`salary_usd_month` integer,
	`seniority` text,
	`role_type` text,
	`required_skills` text,
	`stage` text DEFAULT 'discovered' NOT NULL,
	`substate` text,
	`status` text DEFAULT 'active' NOT NULL,
	`priority` text DEFAULT 'medium' NOT NULL,
	`plan_b` integer DEFAULT false NOT NULL,
	`fraud_flag` integer DEFAULT false NOT NULL,
	`ready_without_asking` integer DEFAULT false NOT NULL,
	`qualification` text,
	`rule_result` text,
	`approved_rule_ids` text NOT NULL,
	`score` integer,
	`sub_scores` text,
	`close_reason` text,
	`close_note` text,
	`company_feedback` text,
	`our_hypotheses` text,
	`do_not_reapply` integer DEFAULT false NOT NULL,
	`reactivate_at` integer,
	`stage_changed_at` integer NOT NULL,
	`closed_at` integer,
	FOREIGN KEY (`company_id`) REFERENCES `companies`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`strategy_id`) REFERENCES `strategies`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `opportunities_user_key_uq` ON `opportunities` (`user_id`,`key`);--> statement-breakpoint
CREATE INDEX `opportunities_normalized_url_idx` ON `opportunities` (`normalized_url`);--> statement-breakpoint
CREATE TABLE `opportunity_contacts` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`user_id` text DEFAULT 'local' NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`opportunity_id` integer NOT NULL,
	`contact_id` integer NOT NULL,
	FOREIGN KEY (`opportunity_id`) REFERENCES `opportunities`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`contact_id`) REFERENCES `contacts`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `opportunity_contacts_uq` ON `opportunity_contacts` (`opportunity_id`,`contact_id`);--> statement-breakpoint
CREATE TABLE `profile` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`user_id` text DEFAULT 'local' NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`full_name` text DEFAULT '' NOT NULL,
	`location` text DEFAULT 'Quito, Ecuador' NOT NULL,
	`country` text DEFAULT 'Ecuador' NOT NULL,
	`english_level` text DEFAULT 'B2' NOT NULL,
	`target_salary_usd_month` integer DEFAULT 3000 NOT NULL,
	`floor_salary_usd_month` integer DEFAULT 2500 NOT NULL,
	`contract_modes` text NOT NULL,
	`master_cv` text DEFAULT '' NOT NULL,
	`role_types` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `settings` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`user_id` text DEFAULT 'local' NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`follow_up_cadence` text NOT NULL,
	`stall_days` text NOT NULL,
	`fx_rates` text NOT NULL,
	`hours_per_month` integer DEFAULT 160 NOT NULL,
	`weekly_applications_goal` integer DEFAULT 10 NOT NULL,
	`baseline_interviews_per_week` integer,
	`baseline_applied_to_screening` integer,
	`backup_dir` text,
	`backup_keep` integer DEFAULT 30 NOT NULL,
	`last_backup_at` integer,
	`stage_assignees` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `skills` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`user_id` text DEFAULT 'local' NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`name` text NOT NULL,
	`level` text DEFAULT 'have' NOT NULL,
	`years` integer
);
--> statement-breakpoint
CREATE TABLE `strategies` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`user_id` text DEFAULT 'local' NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`name` text NOT NULL,
	`description` text DEFAULT '' NOT NULL,
	`goal` text NOT NULL,
	`free_criteria` text DEFAULT '' NOT NULL,
	`sources` text NOT NULL,
	`schedule` text NOT NULL,
	`autonomy` text NOT NULL,
	`company_suggestions` text DEFAULT 'suggest' NOT NULL,
	`weights` text NOT NULL,
	`threshold` integer NOT NULL,
	`active` integer DEFAULT true NOT NULL
);
--> statement-breakpoint
CREATE TABLE `strategy_rules` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`user_id` text DEFAULT 'local' NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`strategy_id` integer NOT NULL,
	`position` integer NOT NULL,
	`conditions` text NOT NULL,
	`effect` text NOT NULL,
	`points` integer,
	`note` text,
	`enabled` integer DEFAULT true NOT NULL,
	`on_missing` text DEFAULT 'block' NOT NULL,
	FOREIGN KEY (`strategy_id`) REFERENCES `strategies`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `strategy_rules_strategy_idx` ON `strategy_rules` (`strategy_id`,`position`);--> statement-breakpoint
CREATE TABLE `tasks` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`user_id` text DEFAULT 'local' NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`opportunity_id` integer,
	`title` text NOT NULL,
	`kind` text DEFAULT 'other' NOT NULL,
	`assignee` text DEFAULT 'me' NOT NULL,
	`due_at` integer NOT NULL,
	`status` text DEFAULT 'open' NOT NULL,
	`done_at` integer,
	FOREIGN KEY (`opportunity_id`) REFERENCES `opportunities`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `truth_rules` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`user_id` text DEFAULT 'local' NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`statement` text NOT NULL
);
