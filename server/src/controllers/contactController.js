'use strict';

const { ContactMessage } = require('../models');
const notificationService = require('../services/notificationService');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');

/** Public contact form — stores the message and raises an in-app notification. */
const submitContact = asyncHandler(async (req, res) => {
  const { name, email, subject, message } = req.body;
  const contact = await ContactMessage.create({ name, email, subject, message });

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
    message: 'Thank you! Your message has been received — we will reply soon.',
  });
});

const listContacts = asyncHandler(async (_req, res) => {
  const messages = await ContactMessage.find().sort({ createdAt: -1 }).limit(100);
  res.json({ success: true, data: { messages } });
});

const markContactRead = asyncHandler(async (req, res) => {
  const contact = await ContactMessage.findByIdAndUpdate(
    req.params.id,
    { $set: { read: true } },
    { new: true }
  );
  if (!contact) throw ApiError.notFound('Message not found');
  res.json({ success: true, data: { contact } });
});

module.exports = { submitContact, listContacts, markContactRead };
