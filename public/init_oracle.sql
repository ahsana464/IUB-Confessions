
CREATE TABLE users (
  user_id      NUMBER PRIMARY KEY,
  email        VARCHAR2(255)  UNIQUE,
  username     VARCHAR2(100) UNIQUE,
  password     VARCHAR2(255),
  created_at   DATE DEFAULT SYSDATE 

);
CREATE SEQUENCE seq_users START WITH 1 INCREMENT BY 1 NOCACHE NOPAUSE;

CREATE TABLE confessions (
  confession_id   NUMBER PRIMARY KEY,
  user_id         NUMBER,
  content         CLOB,
  display_username NUMBER(1) DEFAULT 0,
  username_snapshot VARCHAR2(100),
  likes_count     NUMBER DEFAULT 0,
  created_at      DATE DEFAULT SYSDATE,
  CONSTRAINT fk_conf_user FOREIGN KEY (user_id) REFERENCES users(user_id)
);
CREATE SEQUENCE seq_confessions START WITH 1 INCREMENT BY 1 NOCACHE NOPAUSE;

CREATE TABLE likes (
  like_id       NUMBER PRIMARY KEY,
  user_id       NUMBER,
  confession_id NUMBER,
  created_at    DATE DEFAULT SYSDATE,
  CONSTRAINT fk_like_user FOREIGN KEY (user_id) REFERENCES users(user_id),
  CONSTRAINT fk_like_conf FOREIGN KEY (confession_id) REFERENCES confessions(confession_id)
);
CREATE SEQUENCE seq_likes START WITH 1 INCREMENT BY 1 NOCACHE NOPAUSE;

CREATE TABLE comments (
  comment_id    NUMBER PRIMARY KEY,
  user_id       NUMBER,
  confession_id NUMBER,
  content       CLOB,
  username_snapshot VARCHAR2(100),
  created_at    DATE DEFAULT SYSDATE,
  CONSTRAINT fk_comment_user FOREIGN KEY (user_id) REFERENCES users(user_id),
  CONSTRAINT fk_comment_conf FOREIGN KEY (confession_id) REFERENCES confessions(confession_id)
);
CREATE SEQUENCE seq_comments START WITH 1 INCREMENT BY 1 NOCACHE NOPAUSE;

CREATE TABLE messages (
  message_id   NUMBER PRIMARY KEY,
  sender_id    NUMBER,
  receiver_id  NUMBER,
  content      CLOB,
  is_read      NUMBER(1) DEFAULT 0,
  created_at   DATE DEFAULT SYSDATE,
  CONSTRAINT fk_msg_sender FOREIGN KEY (sender_id) REFERENCES users(user_id),
  CONSTRAINT fk_msg_receiver FOREIGN KEY (receiver_id) REFERENCES users(user_id)
);
CREATE SEQUENCE seq_messages START WITH 1 INCREMENT BY 1 NOCACHE NOPAUSE;










