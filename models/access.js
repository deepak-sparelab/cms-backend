const read = ['content.read', 'media.read', 'settings.read'];
const edit = ['content.create', 'content.edit', 'content.submit', 'media.upload', 'media.edit'];
const grants = {
  viewer: read,
  editor: [...read, ...edit],
  reviewer: [...read, 'content.review'],
  'content-manager': [...read, ...edit, 'content.archive', 'content.publish', 'content.unpublish',
    'content.rollback', 'media.delete', 'settings.edit', 'audit.read']
};
const protectedPermissions = ['users.read', 'users.manage', 'roles.read', 'roles.manage', 'content.override', 'sessions.manage'];
const permissions = [...new Set([...protectedPermissions, ...Object.values(grants).flat()])];
grants['super-admin'] = permissions;
module.exports = { grants, permissions, protectedPermissions };
