ALTER TABLE `questions`
  ADD COLUMN `question_type` ENUM('MCQ', 'Subjective') NOT NULL DEFAULT 'MCQ',
  ADD COLUMN `marks` INT NOT NULL DEFAULT 1;

ALTER TABLE `questions`
  MODIFY `op_a` TEXT NULL,
  MODIFY `op_b` TEXT NULL,
  MODIFY `op_c` TEXT NULL,
  MODIFY `op_d` TEXT NULL,
  MODIFY `answer` ENUM('A', 'B', 'C', 'D') NULL;
