ALTER TABLE `Company` ADD COLUMN `fiscalNotes` TEXT NULL;

UPDATE `Company`
SET `fiscalNotes` = `notes`
WHERE `notesScope` = 'FISCAL' AND `notes` IS NOT NULL;
