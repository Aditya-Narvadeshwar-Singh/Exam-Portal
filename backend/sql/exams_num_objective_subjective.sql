-- Optional manual migration (the server also adds these via ensureExamEligibilityColumns.js)
ALTER TABLE `exams` ADD COLUMN `num_objective` INT NOT NULL DEFAULT 0;
ALTER TABLE `exams` ADD COLUMN `num_subjective` INT NOT NULL DEFAULT 0;
