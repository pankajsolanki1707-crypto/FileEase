CREATE TABLE IF NOT EXISTS `orders` (
	`id` text PRIMARY KEY NOT NULL,
	`uid` text NOT NULL,
	`plan` text NOT NULL,
	`amount` integer NOT NULL,
	`created` integer NOT NULL,
	`state` text NOT NULL,
	`hold` text,
	`paid` integer,
	`ends` integer
);


CREATE UNIQUE INDEX IF NOT EXISTS `orders_hold_unique` ON `orders` (`hold`);

CREATE INDEX IF NOT EXISTS `orders_user` ON `orders` (`uid`,`created`);

CREATE TABLE IF NOT EXISTS `usage` (
	`id` text PRIMARY KEY NOT NULL,
	`count` integer NOT NULL
);
