CREATE TABLE `hosted_file_chunks` (
	`object_key` text NOT NULL,
	`part` integer NOT NULL,
	`encoded` text NOT NULL,
	PRIMARY KEY(`object_key`, `part`),
	CONSTRAINT "hosted_file_part_bounds" CHECK(typeof("hosted_file_chunks"."part")='integer' AND "hosted_file_chunks"."part" BETWEEN 0 AND 13),
	CONSTRAINT "hosted_file_chunk_size" CHECK(typeof("hosted_file_chunks"."encoded")='text' AND length("hosted_file_chunks"."encoded") BETWEEN 4 AND 524288)
);
