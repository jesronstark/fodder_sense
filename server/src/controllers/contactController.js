'use strict';

const { one, many } = require('../config/db');
const notificationService = require('../services/notificationService');
const { camelizeRow, isUuid } = require('../utils/serialize');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');

/** Public contact form — stores the message and raises an in-app notification. */
const submitContact = asyncHandler(async (req, res) => {
  const { name, email, subject, message } = req.body;
  const row = await one(
    `INSERT INTO contact_messages (name, email, subject, message)
     VALUES ($1, $2, $3, $4)
     RETURNING *`,
    [name, String(email).toLowerCase(), subject, message]
  );
  const contact = camelizeRow(row);

  await notificationService.createNotification({
    type: 'contact',
    severity: 'info',
    title: `New message: ${subject}`,
    message: `${name} (${email}) wrote: ${message.slice(0, 240)}`,
    metadata: { contactId: contact.id },
  });

  res.status(201).json({
    success: true,
    data: { contact },
    message: 'Thank you! Your message has been received \u2014 we will reply soon.',
  });
});

const listContacts = asyncHandler(async (_req, res) => {
  const rows = await many('SELECT * FROM contact_messages ORDER BY created_at DESC LIMIT 100');
  res.json({ success: true, data: { messages: rows.map(camelizeRow) } });
});

const markContactRead = asyncHandler(async (req, res) => {
  if (!isUuid(req.params.id)) throw ApiError.notFound('Message not found');
  const row = await one(
    'UPDATE contact_messages SET read = true WHERE id = $1 RETURNING *',
    [req.params.id]
  );
  if (!row) throw ApiError.notFound('Message not found');
  res.json({ success: true, data: { contact: camelizeRow(row) } });
});

module.exports = { submitContact, listContacts, markContactRead };
