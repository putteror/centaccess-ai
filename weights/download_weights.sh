#!/usr/bin/env bash
set -e
cd "$(dirname "$0")/.."
mkdir -p weights/face weights/ocr weights/spatial weights/stt
# 1. Face AI Models (YuNet & SFace)
curl -L -o weights/face/face_detection_yunet_2023mar.onnx \
  https://github.com/opencv/opencv_zoo/raw/main/models/face_detection_yunet/face_detection_yunet_2023mar.onnx
curl -L -o weights/face/face_recognition_sface_2021dec.onnx \
  https://github.com/opencv/opencv_zoo/raw/main/models/face_recognition_sface/face_recognition_sface_2021dec.onnx

# 2. Spatial AI Models (YOLOv10n - Apache 2.0)
curl -L -o weights/spatial/yolov10n.onnx \
  https://github.com/THU-MIG/yolov10/releases/download/v1.1/yolov10n.onnx

echo "Models downloaded successfully into weights/."
