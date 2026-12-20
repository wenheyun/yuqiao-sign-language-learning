-- 手语学习网站数据库结构（MySQL 8.0.16+）
-- 在用户提供的表结构上修正 TEXT 默认值，并补充角色、外键和必要唯一约束。
-- 不执行 DROP TABLE；请在空数据库中初始化。

CREATE DATABASE IF NOT EXISTS sign_language_learning
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_0900_ai_ci;

USE sign_language_learning;
SET NAMES utf8mb4;
SET time_zone = '+00:00';

-- 用户表：密码仅保存 bcrypt 哈希，role 不允许由注册接口指定。
CREATE TABLE `user` (
  `id` INT PRIMARY KEY AUTO_INCREMENT COMMENT '用户ID',
  `username` VARCHAR(50) NOT NULL UNIQUE COMMENT '账号',
  `password` VARCHAR(100) NOT NULL COMMENT 'bcrypt 密码哈希',
  `nickname` VARCHAR(50) DEFAULT '' COMMENT '昵称',
  `role` ENUM('user', 'admin', 'sub_admin') NOT NULL DEFAULT 'user' COMMENT '用户角色：user普通用户 admin主管理员 sub_admin子管理员',
  `create_time` DATETIME DEFAULT CURRENT_TIMESTAMP,
  `update_time` DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 手语分类表（字母/数字/日常词/短句）。
CREATE TABLE `sign_category` (
  `id` INT PRIMARY KEY AUTO_INCREMENT,
  `category_name` VARCHAR(50) NOT NULL UNIQUE COMMENT '分类名称',
  `sort` INT DEFAULT 0 COMMENT '排序号',
  `create_time` DATETIME DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 手语词条表。word 全局唯一，避免文字匹配时出现多个不确定结果。
CREATE TABLE `sign_word` (
  `id` INT PRIMARY KEY AUTO_INCREMENT,
  `category_id` INT NOT NULL COMMENT '分类id，关联sign_category',
  `word` VARCHAR(100) NOT NULL UNIQUE COMMENT '中文词语/句子',
  `video_url` VARCHAR(255) DEFAULT '' COMMENT '授权手语视频地址',
  `image_url` VARCHAR(500) DEFAULT '' COMMENT '示意图地址；占位图可用于未授权素材的联调',
  `caption_url` VARCHAR(500) DEFAULT '' COMMENT '与视频真实配套的WebVTT字幕地址',
  `description` TEXT NULL COMMENT '补充说明',
  `difficulty` TINYINT DEFAULT 1 COMMENT '难度：1简单 2中等 3困难',
  `create_time` DATETIME DEFAULT CURRENT_TIMESTAMP,
  KEY `idx_sign_word_category` (`category_id`),
  CONSTRAINT `chk_sign_word_difficulty` CHECK (`difficulty` BETWEEN 1 AND 3),
  CONSTRAINT `fk_sign_word_category`
    FOREIGN KEY (`category_id`) REFERENCES `sign_category` (`id`)
    ON UPDATE RESTRICT ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 用户学习进度表：收藏与学习状态共用一行，由后端分别更新。
-- last_study_time 不使用 ON UPDATE，避免收藏操作被误记为学习行为。
CREATE TABLE `user_progress` (
  `id` INT PRIMARY KEY AUTO_INCREMENT,
  `user_id` INT NOT NULL COMMENT '用户id',
  `word_id` INT NOT NULL COMMENT '手语词条id',
  `is_learned` TINYINT DEFAULT 0 COMMENT '0未学 1已学',
  `is_collect` TINYINT DEFAULT 0 COMMENT '0未收藏 1收藏',
  `last_study_time` DATETIME NULL DEFAULT NULL COMMENT '最后一次明确学习操作时间',
  UNIQUE KEY `user_word_unique` (`user_id`,`word_id`),
  KEY `idx_user_progress_word` (`word_id`),
  CONSTRAINT `chk_user_progress_learned` CHECK (`is_learned` IN (0, 1)),
  CONSTRAINT `chk_user_progress_collect` CHECK (`is_collect` IN (0, 1)),
  CONSTRAINT `fk_user_progress_user`
    FOREIGN KEY (`user_id`) REFERENCES `user` (`id`)
    ON UPDATE RESTRICT ON DELETE CASCADE,
  CONSTRAINT `fk_user_progress_word`
    FOREIGN KEY (`word_id`) REFERENCES `sign_word` (`id`)
    ON UPDATE RESTRICT ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 自测题目表：支持选择、填空和实操三类。选择/填空使用 answer；
-- 实操题不自动判分，options 可为空，answer 仅保存参考词语。
CREATE TABLE `sign_test` (
  `id` INT PRIMARY KEY AUTO_INCREMENT,
  `word_id` INT NOT NULL COMMENT '关联手语词条',
  `type` VARCHAR(24) NOT NULL DEFAULT 'choice_word' COMMENT 'choice_word/choice_meaning/fill_word/fill_meaning/practical',
  `question` VARCHAR(300) NOT NULL COMMENT '题目',
  `answer` VARCHAR(255) NOT NULL COMMENT '参考/正确答案',
  `option_a` VARCHAR(255) NULL,
  `option_b` VARCHAR(255) NULL,
  `option_c` VARCHAR(255) NULL,
  `option_d` VARCHAR(255) NULL,
  `create_time` DATETIME DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY `uniq_sign_test_word_type` (`word_id`, `type`),
  KEY `idx_sign_test_word` (`word_id`),
  KEY `idx_sign_test_type` (`type`),
  CONSTRAINT `fk_sign_test_word`
    FOREIGN KEY (`word_id`) REFERENCES `sign_word` (`id`)
    ON UPDATE RESTRICT ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 自测成绩记录：每次登录用户提交保存一条；游客成绩仅在本次页面展示。
CREATE TABLE `test_attempt` (
  `id` BIGINT PRIMARY KEY AUTO_INCREMENT,
  `user_id` INT NOT NULL COMMENT '用户ID',
  `total_questions` TINYINT UNSIGNED NOT NULL COMMENT '参与自动判分的题数',
  `correct_count` TINYINT UNSIGNED NOT NULL COMMENT '答对题数',
  `practical_count` TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT '实操题数量，不计入正确率',
  `question_types` VARCHAR(100) NOT NULL DEFAULT '' COMMENT '本次题型，逗号分隔',
  `score` TINYINT UNSIGNED NOT NULL COMMENT '自动判分得分0至100',
  `create_time` DATETIME DEFAULT CURRENT_TIMESTAMP,
  KEY `idx_test_attempt_user_time` (`user_id`, `create_time`),
  CONSTRAINT `fk_test_attempt_user`
    FOREIGN KEY (`user_id`) REFERENCES `user` (`id`)
    ON UPDATE RESTRICT ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 登录用户的错题本：同一题重复做错只累加次数，答对后标记为已掌握。
CREATE TABLE `wrong_question` (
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

-- 翻译历史记录表：result_json 由后端写入 JSON 字符串，读取时安全解析。
CREATE TABLE `translate_history` (
  `id` INT PRIMARY KEY AUTO_INCREMENT,
  `user_id` INT NOT NULL,
  `input_text` TEXT NOT NULL COMMENT '用户输入原文',
  `result_json` TEXT NULL COMMENT '拆分后的手语词汇序列 JSON',
  `create_time` DATETIME DEFAULT CURRENT_TIMESTAMP,
  KEY `idx_translate_history_user` (`user_id`, `create_time`),
  CONSTRAINT `fk_translate_history_user`
    FOREIGN KEY (`user_id`) REFERENCES `user` (`id`)
    ON UPDATE RESTRICT ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 管理员操作日志：username/role 保存快照，账号删除后仍可追溯操作。
CREATE TABLE `operation_log` (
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
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 固定分类目录。
INSERT IGNORE INTO `sign_category` (`id`, `category_name`, `sort`) VALUES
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
  (14, '公共服务', 14);

-- 托管部署没有持久化本地磁盘，词条图片直接存入数据库。
CREATE TABLE IF NOT EXISTS `stored_file` (
  `file_name` VARCHAR(180) PRIMARY KEY,
  `content_type` VARCHAR(64) NOT NULL,
  `size_bytes` INT UNSIGNED NOT NULL,
  `content` LONGBLOB NOT NULL,
  `create_time` DATETIME DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
