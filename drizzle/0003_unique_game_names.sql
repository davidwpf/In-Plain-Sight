ALTER TABLE `games` ADD `name_key` text;--> statement-breakpoint
CREATE UNIQUE INDEX `games_name_key_idx` ON `games` (`name_key`);