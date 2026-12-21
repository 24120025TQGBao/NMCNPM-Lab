import * as uploadsService from '../services/uploads.service.js';

export async function uploadAvatarHandler(req, res, next) {
  try {
    const { accessToken, userId } = req.auth;
    const result = await uploadsService.uploadAvatar({
      accessToken,
      userId,
      file: req.uploadedFile
    });

    return res.status(201).json({ data: result });
  } catch (err) {
    return next(err);
  }
}

export async function uploadPostMediaHandler(req, res, next) {
  try {
    const { accessToken, userId } = req.auth;
    const result = await uploadsService.uploadPostMedia({
      accessToken,
      userId,
      file: req.uploadedFile
    });

    return res.status(201).json({ data: result });
  } catch (err) {
    return next(err);
  }
}
