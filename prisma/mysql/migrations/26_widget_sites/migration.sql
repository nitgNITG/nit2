-- Sites allowed to run the embeddable accessibility widget, and for how long.
-- CreateTable
CREATE TABLE `WidgetSite` (
    `id` VARCHAR(191) NOT NULL,
    `widget` VARCHAR(191) NOT NULL DEFAULT 'a11y',
    `name` VARCHAR(191) NOT NULL,
    `domains` JSON NOT NULL,
    `startsAt` DATETIME(3) NOT NULL,
    `endsAt` DATETIME(3) NULL,
    `active` BOOLEAN NOT NULL DEFAULT true,
    `options` JSON NULL,
    `tenantSlug` VARCHAR(191) NULL,
    `notes` TEXT NULL,
    `lastSeenAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `WidgetSite_widget_active_idx`(`widget`, `active`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
