// Общие типы для всех мессенджеров. Логика бота работает только с ними
// и ничего не знает про Telegram или MAX. Чтобы добавить новый канал,
// достаточно написать адаптер, который приводит входящее сообщение к
// IncomingMessage и умеет отправлять ответ.

export type Channel = "telegram" | "max";

export type IncomingMessage = {
  channel: Channel;
  /** Идентификатор чата в виде строки: у Telegram и MAX разные типы. */
  chatId: string;
  /** Идентификатор сообщения, нужен для защиты от повторной обработки. */
  messageId: string;
  text: string;
  /** Имя пользователя, если мессенджер его прислал. Только для приветствия. */
  userName?: string;
};

export type Reply = {
  text: string;
};
