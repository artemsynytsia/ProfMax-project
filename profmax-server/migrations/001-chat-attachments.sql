-- ============================================================
--  001-chat-attachments.sql — вкладення в повідомленнях чату
--
--  Додає до chat_message два поля під фото та відео. Обидва
--  необов'язкові: у звичайного текстового повідомлення вони лишаються
--  NULL, тому наявні дані міграція не чіпає.
--
--    attachment_url  — шлях, який роздає express.static:
--                      /uploads/chat/customer-5-1786364489771.jpg
--    attachment_type — 'image' або 'video'; тримаємо окремо, щоб клієнт
--                      не мусив вгадувати тег за розширенням файлу
--
--  Запуск:
--    psql -U postgres -d profmax -f migrations/001-chat-attachments.sql
--
--  IF NOT EXISTS — щоб повторний запуск не був помилкою.
-- ============================================================

ALTER TABLE chat_message
  ADD COLUMN IF NOT EXISTS attachment_url  TEXT,
  ADD COLUMN IF NOT EXISTS attachment_type TEXT;

-- Повідомлення без тексту дозволене лише коли є вкладення: інакше
-- порожній рядок міг би поїхати в стрічку як порожня бульбашка.
ALTER TABLE chat_message
  DROP CONSTRAINT IF EXISTS chat_message_has_content;

ALTER TABLE chat_message
  ADD CONSTRAINT chat_message_has_content
  CHECK (
    (message IS NOT NULL AND btrim(message) <> '')
    OR attachment_url IS NOT NULL
  );
