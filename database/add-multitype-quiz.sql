-- 多题型自测、服务端错题本与分类扩展（在已有库上执行一次）
-- 适用于 MySQL 8.0.16+；新库直接使用 schema.sql，无需执行本文件。
USE sign_language_learning;
SET NAMES utf8mb4;

INSERT INTO `sign_category` (`id`, `category_name`, `sort`) VALUES
  (1, '字母', 1),
  (2, '数字', 2),
  (3, '问候社交', 3),
  (4, '短句', 4),
  (5, '人物称谓', 5),
  (6, '家庭生活', 6),
  (7, '饮食起居', 7),
  (8, '学习工作', 8),
  (9, '身体健康', 9),
  (10, '情绪感受', 10),
  (11, '时间方位', 11),
  (12, '交通出行', 12),
  (13, '动作行为', 13),
  (14, '公共服务', 14)
ON DUPLICATE KEY UPDATE
  `category_name` = VALUES(`category_name`),
  `sort` = VALUES(`sort`);

ALTER TABLE `sign_test`
  ADD COLUMN `type` VARCHAR(24) NOT NULL DEFAULT 'choice_word' AFTER `word_id`,
  MODIFY COLUMN `question` VARCHAR(300) NOT NULL COMMENT '题目',
  MODIFY COLUMN `answer` VARCHAR(255) NOT NULL COMMENT '参考/正确答案',
  MODIFY COLUMN `option_a` VARCHAR(255) NULL,
  MODIFY COLUMN `option_b` VARCHAR(255) NULL,
  MODIFY COLUMN `option_c` VARCHAR(255) NULL,
  MODIFY COLUMN `option_d` VARCHAR(255) NULL,
  DROP CHECK `chk_sign_test_answer`,
  ADD UNIQUE KEY `uniq_sign_test_word_type` (`word_id`, `type`),
  ADD KEY `idx_sign_test_type` (`type`);

ALTER TABLE `test_attempt`
  ADD COLUMN `practical_count` TINYINT UNSIGNED NOT NULL DEFAULT 0 AFTER `correct_count`,
  ADD COLUMN `question_types` VARCHAR(100) NOT NULL DEFAULT '' AFTER `practical_count`,
  MODIFY COLUMN `total_questions` TINYINT UNSIGNED NOT NULL COMMENT '参与自动判分的题数';

CREATE TABLE IF NOT EXISTS `wrong_question` (
  `id` BIGINT PRIMARY KEY AUTO_INCREMENT,
  `user_id` INT NOT NULL,
  `test_id` INT NOT NULL,
  `wrong_count` INT UNSIGNED NOT NULL DEFAULT 1 COMMENT '累计答错次数',
  `last_answer` VARCHAR(255) NOT NULL DEFAULT '' COMMENT '最近一次错误作答',
  `is_resolved` TINYINT NOT NULL DEFAULT 0 COMMENT '0待复习 1已答对掌握',
  `last_wrong_time` DATETIME DEFAULT CURRENT_TIMESTAMP,
  `create_time` DATETIME DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY `uniq_wrong_user_test` (`user_id`, `test_id`),
  KEY `idx_wrong_user_resolved` (`user_id`, `is_resolved`),
  CONSTRAINT `chk_wrong_resolved` CHECK (`is_resolved` IN (0, 1)),
  CONSTRAINT `fk_wrong_user`
    FOREIGN KEY (`user_id`) REFERENCES `user` (`id`)
    ON UPDATE RESTRICT ON DELETE CASCADE,
  CONSTRAINT `fk_wrong_test`
    FOREIGN KEY (`test_id`) REFERENCES `sign_test` (`id`)
    ON UPDATE RESTRICT ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
