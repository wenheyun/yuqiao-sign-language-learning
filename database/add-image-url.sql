-- 增量迁移：为已有数据库补充示意图字段（image_url）。
-- 新库直接执行 schema.sql 即可，不要重复执行本文件。
-- 需要 root 或具备 ALTER 权限的账号；脚本可重复执行。
USE sign_language_learning;

SET @column_exists := (
  SELECT COUNT(*)
  FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'sign_word'
    AND COLUMN_NAME = 'image_url'
);
SET @ddl := IF(
  @column_exists = 0,
  'ALTER TABLE sign_word ADD COLUMN image_url VARCHAR(500) DEFAULT '''' COMMENT ''示意图地址；占位图可用于未授权素材的联调'' AFTER video_url',
  'SELECT ''image_url already exists'' AS message'
);
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
