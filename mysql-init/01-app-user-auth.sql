-- Use mysql_native_password so PyMySQL works without the cryptography package
ALTER USER 'app_user'@'%' IDENTIFIED WITH mysql_native_password BY 'password';
FLUSH PRIVILEGES;
