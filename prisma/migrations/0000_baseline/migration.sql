-- CreateTable
CREATE TABLE `appconfig` (
    `id` VARCHAR(191) NOT NULL,
    `value` JSON NOT NULL,
    `updatedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    PRIMARY KEY (`id` ASC)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `automationtask` (
    `id` VARCHAR(191) NOT NULL,
    `taskType` VARCHAR(191) NOT NULL,
    `status` ENUM('PENDING', 'PROCESSING', 'COMPLETED', 'FAILED') NOT NULL DEFAULT 'PENDING',
    `companyId` VARCHAR(191) NULL,
    `closingId` VARCHAR(191) NULL,
    `referencePeriod` DATETIME(3) NULL,
    `payload` LONGTEXT NULL,
    `result` LONGTEXT NULL,
    `errorMessage` TEXT NULL,
    `attempts` INTEGER NOT NULL DEFAULT 0,
    `maxAttempts` INTEGER NOT NULL DEFAULT 3,
    `startedAt` DATETIME(3) NULL,
    `completedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `AutomationTask_closingId_fkey`(`closingId` ASC),
    INDEX `AutomationTask_companyId_fkey`(`companyId` ASC),
    INDEX `AutomationTask_status_createdAt_idx`(`status` ASC, `createdAt` ASC),
    PRIMARY KEY (`id` ASC)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `closing` (
    `id` VARCHAR(191) NOT NULL,
    `companyId` VARCHAR(191) NOT NULL,
    `type` ENUM('FISCAL', 'DP', 'CUSHMAN', 'CONTABIL', 'PARCELAMENTO', 'BPO', 'BPO_FISCAL') NOT NULL,
    `referencePeriod` DATETIME(3) NOT NULL,
    `status` ENUM('PENDING', 'IN_PROGRESS', 'COMPLETED', 'NOT_APPLICABLE') NOT NULL DEFAULT 'PENDING',
    `dashboardMetrics` LONGTEXT NULL,
    `columnsData` LONGTEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `Closing_companyId_type_referencePeriod_key`(`companyId` ASC, `type` ASC, `referencePeriod` ASC),
    INDEX `idx_closing_period`(`referencePeriod` ASC),
    INDEX `idx_closing_type_period`(`type` ASC, `referencePeriod` ASC),
    PRIMARY KEY (`id` ASC)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `company` (
    `id` VARCHAR(191) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `cnpj` VARCHAR(191) NOT NULL,
    `taxRegime` ENUM('MEI', 'SIMPLES_NACIONAL', 'SIMPLES_NACIONAL_HIBRIDO', 'LUCRO_PRESUMIDO', 'LUCRO_REAL_TRIMESTRAL', 'LUCRO_REAL_ESTIMATIVA', 'LUCRO_REAL_ANUAL', 'IMUNE_IRPJ', 'CONDOMINIOS', 'DOMESTICA', 'ASSOCIACOES', 'PESSOA_FISICA') NOT NULL,
    `contractDate` DATETIME(3) NULL,
    `obligationStartDate` DATETIME(3) NULL,
    `exitDate` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,
    `deletedAt` DATETIME(3) NULL,
    `activeSectors` VARCHAR(191) NULL,
    `certificateExpiration` VARCHAR(191) NULL,
    `certificateIssue` VARCHAR(191) NULL,
    `certificatePassword` TEXT NULL,
    `certificateType` VARCHAR(191) NULL,
    `city` VARCHAR(191) NULL,
    `cityHallLink` VARCHAR(191) NULL,
    `cityHallLogin` VARCHAR(191) NULL,
    `code` VARCHAR(191) NULL,
    `companyType` VARCHAR(191) NULL,
    `deliveryMethod` VARCHAR(191) NULL,
    `dissidioMonthYear` VARCHAR(191) NULL,
    `ginfessPassword` TEXT NULL,
    `gissOnlinePassword` TEXT NULL,
    `groupName` VARCHAR(191) NULL,
    `hasClientCertificate` BOOLEAN NOT NULL DEFAULT false,
    `municipalRegistration` VARCHAR(191) NULL,
    `notes` TEXT NULL,
    `notesScope` VARCHAR(191) NULL DEFAULT 'GERAL',
    `stateRegistration` VARCHAR(191) NULL,
    `targetProxyDate` DATETIME(3) NULL,
    `tradeName` VARCHAR(191) NULL,
    `legacyData` LONGTEXT NULL,
    `exitMonthHasObligations` BOOLEAN NOT NULL DEFAULT false,
    `sdLogin` VARCHAR(191) NULL,
    `sdPassword` TEXT NULL,
    `nfAccessType` VARCHAR(191) NULL,
    `nfLogin` VARCHAR(191) NULL,
    `nfPassword` TEXT NULL,
    `targetProxyIssueDate` DATETIME(3) NULL,
    `fgtsProxyIssueDate` DATETIME(3) NULL,
    `fgtsProxyDate` DATETIME(3) NULL,
    `decProxyIssueDate` DATETIME(3) NULL,
    `decProxyDate` DATETIME(3) NULL,
    `empregadorProxyIssueDate` DATETIME(3) NULL,
    `empregadorProxyDate` DATETIME(3) NULL,
    `isSuspended` BOOLEAN NOT NULL DEFAULT false,
    `suspendedAt` DATETIME(0) NULL,
    `suspendedReason` TEXT NULL,
    `hasBpo` BOOLEAN NOT NULL DEFAULT false,
    `bpoConfig` JSON NULL,
    `hasBpoFiscal` BOOLEAN NOT NULL DEFAULT false,
    `bpoFiscalConfig` JSON NULL,

    UNIQUE INDEX `Company_cnpj_key`(`cnpj` ASC),
    INDEX `idx_company_code`(`code` ASC),
    INDEX `idx_company_dates`(`obligationStartDate` ASC, `exitDate` ASC),
    PRIMARY KEY (`id` ASC)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `companyresponsible` (
    `id` VARCHAR(191) NOT NULL,
    `companyId` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `sector` ENUM('FISCAL', 'DP', 'CUSHMAN', 'CONTABIL', 'PARCELAMENTO', 'BPO', 'BPO_FISCAL') NULL,

    UNIQUE INDEX `CompanyResponsible_companyId_userId_sector_key`(`companyId` ASC, `userId` ASC, `sector` ASC),
    INDEX `CompanyResponsible_userId_fkey`(`userId` ASC),
    INDEX `idx_comp_resp_sector`(`sector` ASC),
    INDEX `idx_comp_resp_user_sector`(`userId` ASC, `sector` ASC),
    PRIMARY KEY (`id` ASC)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `competencesnapshot` (
    `id` VARCHAR(191) NOT NULL,
    `referencePeriod` DATETIME(3) NOT NULL,
    `sector` VARCHAR(50) NOT NULL,
    `snapshotData` LONGTEXT NOT NULL,
    `summary` LONGTEXT NULL,
    `closedByUserId` VARCHAR(191) NULL,
    `closedByName` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `idx_snapshot_period_sector`(`referencePeriod` ASC, `sector` ASC),
    PRIMARY KEY (`id` ASC)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `departmentcolumn` (
    `id` VARCHAR(191) NOT NULL,
    `department` ENUM('FISCAL', 'DP', 'CUSHMAN', 'CONTABIL', 'PARCELAMENTO', 'BPO', 'BPO_FISCAL') NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `inputType` VARCHAR(191) NOT NULL,
    `replicates` BOOLEAN NOT NULL DEFAULT false,
    `isEditable` BOOLEAN NOT NULL DEFAULT true,
    `orderIndex` INTEGER NOT NULL DEFAULT 0,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,
    `countsProgress` BOOLEAN NOT NULL DEFAULT false,
    `columnKey` VARCHAR(191) NULL,
    `popupConfig` LONGTEXT NULL,
    `visibilityConfig` LONGTEXT NULL,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `fieldConfig` LONGTEXT NULL,

    INDEX `idx_dept_col_dept_order`(`department` ASC, `orderIndex` ASC),
    PRIMARY KEY (`id` ASC)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `dominiostagingchange` (
    `id` VARCHAR(36) NOT NULL,
    `companyId` VARCHAR(36) NULL,
    `companyCode` VARCHAR(50) NULL,
    `companyName` VARCHAR(255) NOT NULL,
    `sector` VARCHAR(50) NOT NULL,
    `referencePeriod` VARCHAR(50) NOT NULL,
    `columnKey` VARCHAR(100) NOT NULL,
    `columnLabel` VARCHAR(150) NOT NULL,
    `currentValue` TEXT NULL,
    `proposedValue` TEXT NOT NULL,
    `status` VARCHAR(20) NOT NULL DEFAULT 'PENDING',
    `sourceFile` VARCHAR(255) NULL,
    `approvedBy` VARCHAR(255) NULL,
    `approvedAt` DATETIME(3) NULL,
    `rejectedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `idx_code_period`(`companyCode` ASC, `referencePeriod` ASC),
    INDEX `idx_status_sector`(`status` ASC, `sector` ASC),
    PRIMARY KEY (`id` ASC)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `installmentevent` (
    `id` VARCHAR(191) NOT NULL,
    `planId` VARCHAR(191) NOT NULL,
    `installmentNumber` INTEGER NULL,
    `action` VARCHAR(191) NOT NULL,
    `actorId` VARCHAR(191) NOT NULL,
    `data` LONGTEXT NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `InstallmentEvent_planId_createdAt_idx`(`planId` ASC, `createdAt` ASC),
    PRIMARY KEY (`id` ASC)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `installmentpayment` (
    `id` VARCHAR(191) NOT NULL,
    `planId` VARCHAR(191) NOT NULL,
    `installmentNumber` INTEGER NOT NULL,
    `status` VARCHAR(191) NOT NULL DEFAULT 'PENDING',
    `paidOn` DATE NULL,
    `paidAmount` DECIMAL(14, 2) NULL,
    `note` TEXT NULL,
    `updatedById` VARCHAR(191) NULL,
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `InstallmentPayment_planId_installmentNumber_key`(`planId` ASC, `installmentNumber` ASC),
    PRIMARY KEY (`id` ASC)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `installmentplan` (
    `id` VARCHAR(191) NOT NULL,
    `companyId` VARCHAR(191) NOT NULL,
    `typeName` VARCHAR(191) NOT NULL,
    `totalAmount` DECIMAL(14, 2) NOT NULL,
    `status` VARCHAR(191) NOT NULL DEFAULT 'ATIVO',
    `installmentCount` INTEGER NOT NULL,
    `startsAt` DATE NOT NULL,
    `endsAt` DATE NOT NULL,
    `responsibleId` VARCHAR(191) NULL,
    `lateMode` VARCHAR(191) NULL,
    `lateMonthOffset` INTEGER NULL,
    `dueDay` INTEGER NULL,
    `dueMonthOffset` INTEGER NULL,
    `createdById` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,
    `notes` TEXT NULL,

    INDEX `InstallmentPlan_companyId_idx`(`companyId` ASC),
    PRIMARY KEY (`id` ASC)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `installmentsetting` (
    `id` VARCHAR(191) NOT NULL,
    `lateMode` VARCHAR(191) NOT NULL DEFAULT 'MONTH_TURN',
    `lateMonthOffset` INTEGER NOT NULL DEFAULT 2,
    `dueDay` INTEGER NOT NULL DEFAULT 20,
    `dueMonthOffset` INTEGER NOT NULL DEFAULT 1,
    `updatedAt` DATETIME(3) NOT NULL,
    `closingLinkMode` VARCHAR(191) NOT NULL DEFAULT 'DUE_NEXT_MONTH',

    PRIMARY KEY (`id` ASC)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `installmenttype` (
    `id` VARCHAR(191) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `nameKey` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `InstallmentType_nameKey_key`(`nameKey` ASC),
    PRIMARY KEY (`id` ASC)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `systemlog` (
    `id` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NULL,
    `userEmail` VARCHAR(191) NULL,
    `userName` VARCHAR(191) NULL,
    `action` VARCHAR(191) NOT NULL,
    `entity` VARCHAR(191) NULL,
    `entityId` VARCHAR(191) NULL,
    `details` LONGTEXT NULL,
    `ipAddress` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `idx_syslog_action_created`(`action` ASC, `createdAt` ASC),
    INDEX `idx_syslog_created`(`createdAt` ASC),
    PRIMARY KEY (`id` ASC)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `user` (
    `id` VARCHAR(191) NOT NULL,
    `email` VARCHAR(191) NOT NULL,
    `password` VARCHAR(191) NOT NULL,
    `role` ENUM('ADMIN', 'FISCAL', 'DP', 'SOCIO', 'CONTABIL', 'FINANCEIRO', 'CADASTRO', 'CUSHMAN') NOT NULL DEFAULT 'CADASTRO',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,
    `active` BOOLEAN NOT NULL DEFAULT true,
    `canViewAllCompanies` BOOLEAN NOT NULL DEFAULT true,
    `createdById` VARCHAR(191) NULL,
    `name` VARCHAR(191) NULL,
    `companyScope` ENUM('ALL', 'RESPONSIBLE', 'CUSTOM') NOT NULL DEFAULT 'ALL',
    `exitReason` VARCHAR(191) NULL,
    `leftAt` DATETIME(3) NULL,
    `editOnlyResponsible` BOOLEAN NOT NULL DEFAULT false,

    UNIQUE INDEX `User_email_key`(`email` ASC),
    PRIMARY KEY (`id` ASC)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `usercompanyaccess` (
    `userId` VARCHAR(191) NOT NULL,
    `companyId` VARCHAR(191) NOT NULL,

    INDEX `UserCompanyAccess_companyId_fkey`(`companyId` ASC),
    PRIMARY KEY (`userId` ASC, `companyId` ASC)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `userscreenpermission` (
    `id` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `screen` VARCHAR(191) NOT NULL,
    `allowed` BOOLEAN NOT NULL DEFAULT false,

    UNIQUE INDEX `UserScreenPermission_userId_screen_key`(`userId` ASC, `screen` ASC),
    PRIMARY KEY (`id` ASC)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `usersectorpermission` (
    `id` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `sector` ENUM('FISCAL', 'DP', 'CUSHMAN', 'CONTABIL', 'PARCELAMENTO', 'BPO', 'BPO_FISCAL') NOT NULL,
    `access` ENUM('NONE', 'VIEW', 'EDIT') NOT NULL DEFAULT 'NONE',

    UNIQUE INDEX `UserSectorPermission_userId_sector_key`(`userId` ASC, `sector` ASC),
    PRIMARY KEY (`id` ASC)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `automationtask` ADD CONSTRAINT `AutomationTask_closingId_fkey` FOREIGN KEY (`closingId`) REFERENCES `closing`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `automationtask` ADD CONSTRAINT `AutomationTask_companyId_fkey` FOREIGN KEY (`companyId`) REFERENCES `company`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `closing` ADD CONSTRAINT `Closing_companyId_fkey` FOREIGN KEY (`companyId`) REFERENCES `company`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `companyresponsible` ADD CONSTRAINT `CompanyResponsible_companyId_fkey` FOREIGN KEY (`companyId`) REFERENCES `company`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `companyresponsible` ADD CONSTRAINT `CompanyResponsible_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `user`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `installmentevent` ADD CONSTRAINT `InstallmentEvent_planId_fkey` FOREIGN KEY (`planId`) REFERENCES `installmentplan`(`id`) ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `installmentpayment` ADD CONSTRAINT `InstallmentPayment_planId_fkey` FOREIGN KEY (`planId`) REFERENCES `installmentplan`(`id`) ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `installmentplan` ADD CONSTRAINT `InstallmentPlan_companyId_fkey` FOREIGN KEY (`companyId`) REFERENCES `company`(`id`) ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `usercompanyaccess` ADD CONSTRAINT `UserCompanyAccess_companyId_fkey` FOREIGN KEY (`companyId`) REFERENCES `company`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `usercompanyaccess` ADD CONSTRAINT `UserCompanyAccess_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `user`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `userscreenpermission` ADD CONSTRAINT `UserScreenPermission_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `user`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `usersectorpermission` ADD CONSTRAINT `UserSectorPermission_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `user`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
