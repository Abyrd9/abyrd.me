CREATE TABLE `memory_cards` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`deck_id` integer NOT NULL,
	`position` integer NOT NULL,
	`reference` text NOT NULL,
	`text` text NOT NULL,
	`translation` text DEFAULT 'NET' NOT NULL,
	`hint` text,
	FOREIGN KEY (`deck_id`) REFERENCES `memory_decks`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `memory_cards_deck_id_idx` ON `memory_cards` (`deck_id`);--> statement-breakpoint
CREATE TABLE `memory_decks` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`title` text NOT NULL,
	`description` text DEFAULT '' NOT NULL
);
