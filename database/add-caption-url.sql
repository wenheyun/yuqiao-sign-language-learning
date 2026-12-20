-- 已有数据库执行一次；全新安装直接使用包含 caption_url 的 schema.sql。
USE sign_language_learning;
ALTER TABLE `sign_word`
  ADD COLUMN `caption_url` VARCHAR(500) NOT NULL DEFAULT ''
  COMMENT '与视频真实配套的WebVTT字幕地址'
  AFTER `video_url`;
