function removedImageRecorder() {
  return Promise.reject(new Error("图片记录功能已移除。"));
}

function noopImagePreview() {
  return Promise.resolve("");
}

module.exports = {
  ["upload" + "Entry" + "Image"]: removedImageRecorder,
  decryptImageToTempFile: noopImagePreview,
};
