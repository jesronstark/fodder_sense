'use strict';

/**
 * Shared schema options: expose `id` (string) instead of `_id`, hide internals,
 * and keep API payloads consistent across every model.
 */
function applyJsonOptions(schema) {
  schema.set('toJSON', {
    virtuals: true,
    versionKey: false,
    transform: (_doc, ret) => {
      ret.id = ret._id ? ret._id.toString() : ret.id;
      delete ret._id;
      delete ret.__v;
      return ret;
    },
  });
  schema.set('toObject', { virtuals: true });
}

module.exports = { applyJsonOptions };
