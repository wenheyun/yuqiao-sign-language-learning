-- 增量迁移：子管理员角色、操作日志、自测成绩记录
-- 适用于已存在的 sign_language_learning 数据库，可重复执行。
USE sign_language_learning;
SET NAMES utf8mb4;

-- 主管理员 admin 可管理用户角色与查看日志；子管理员 sub_admin 只能维护词条与素材。
ALTER TABLE `user`
  MODIFY COLUMN `role` ENUM('user', 'admin', 'sub_admin') NOT NULL DEFAULT 'user' COMMENT '用户角色：user普通用户 admin主管理员 sub_admin子管理员';

CREATE TABLE IF NOT EXISTS `operation_log` (
  `id` BIGINT PRIMARY KEY AUTO_INCREMENT,
  `user_id` INT NULL COMMENT '操作者ID；账号删除后保留日志快照',
  `username` VARCHAR(50) NOT NULL COMMENT '操作者账号快照',
  `role` VARCHAR(20) NOT NULL COMMENT '操作者角色快照',
  `action` VARCHAR(50) NOT NULL COMMENT '操作类型，如 word.create、word.export',
  `target_type` VARCHAR(30) NOT NULL COMMENT '目标类型，如 sign_word、user',
  `target_id` VARCHAR(64) DEFAULT '' COMMENT '目标ID或文件名等标识',
  `detail` VARCHAR(500) DEFAULT '' COMMENT '可读的操作摘要，不含密码与令牌',
  `ip` VARCHAR(64) DEFAULT '' COMMENT '请求来源IP',
  `create_time` DATETIME DEFAULT CURRENT_TIMESTAMP,
  KEY `idx_operation_log_time` (`create_time`),
  KEY `idx_operation_log_user` (`user_id`),
  CONSTRAINT `fk_operation_log_user`
    FOREIGN KEY (`user_id`) REFERENCES `user` (`id`)
    ON UPDATE RESTRICT ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='管理员与子管理员操作日志';

CREATE TABLE IF NOT EXISTS `test_attempt` (
  `id` BIGINT PRIMARY KEY AUTO_INCREMENT,
  `user_id` INT NOT NULL COMMENT '用户ID',
  `total_questions` TINYINT UNSIGNED NOT NULL COMMENT '本次题数',
  `correct_count` TINYINT UNSIGNED NOT NULL COMMENT '答对题数',
  `score` TINYINT UNSIGNED NOT NULL COMMENT '得分0至100',
  `create_time` DATETIME DEFAULT CURRENT_TIMESTAMP,
  KEY `idx_test_attempt_user_time` (`user_id`, `create_time`),
  CONSTRAINT `fk_test_attempt_user`
    FOREIGN KEY (`user_id`) REFERENCES `user` (`id`)
    ON UPDATE RESTRICT ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='用户自测成绩记录，用于个人学习统计';
