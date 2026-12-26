import type {PercentCrop} from "react-image-crop";

import {Button, Modal} from "@heroui/react";
import {useRef, useState} from "react";
import {centerCrop, makeAspectCrop, ReactCrop} from "react-image-crop";
import "react-image-crop/dist/ReactCrop.css";

import {CONFIG} from "../config.ts";

import {useWork} from "./data.ts";
import {useHere} from "./inside.tsx";
import {Said} from "./parts.tsx";
import {jpeg, upload} from "./photo.ts";

/** The part inside the frame, as a small square JPEG */
function cut(img: HTMLImageElement, c: PercentCrop) {
  const size = CONFIG.groupPhotoSize;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const [w, h] = [img.naturalWidth / 100, img.naturalHeight / 100];
  const pen = canvas.getContext("2d")!;
  pen.imageSmoothingQuality = "high";
  pen.fillStyle = "white";
  pen.fillRect(0, 0, size, size);
  pen.drawImage(img, c.x * w, c.y * h, c.width * w, c.height * h, 0, 0, size, size);

  return jpeg(canvas, 0.85);
}

const LABELS = {cropArea: "要留下的範圍，用方向鍵移動", nwDragHandle: "左上角，用方向鍵改大小", nDragHandle: "上邊", neDragHandle: "右上角，用方向鍵改大小", eDragHandle: "右邊", seDragHandle: "右下角，用方向鍵改大小", sDragHandle: "下邊", swDragHandle: "左下角，用方向鍵改大小", wDragHandle: "左邊"};

/** A dialog, not a panel from the bottom: pulling the frame down would close a panel. `onDone` gets the id of the picture on the server. */
export function CropDialog({src, onDone, onClose}: {src: string; onDone: (id: string) => void; onClose: () => void}) {
  const {me} = useHere();
  const [crop, setCrop] = useState<PercentCrop>();
  const [isBroken, setBroken] = useState(false);
  const img = useRef<HTMLImageElement>(null);
  const work = useWork();
  const use = () => void work.run(async () => onDone(await upload(await cut(img.current!, crop!), me.id)));

  return (
    <Modal.Backdrop isOpen isDismissable={false} onOpenChange={(is) => !is && onClose()}>
      <Modal.Container placement="center">
        <Modal.Dialog className="max-w-[420px]">
          <Modal.Header><Modal.Heading>調整照片</Modal.Heading></Modal.Header>
          <Modal.Body className="flex flex-col items-center gap-3 text-foreground">
            {isBroken ? <p className="py-6 text-[15px]" role="alert">這張照片打不開，請換一張。</p> : (
              <>
                <ReactCrop circularCrop keepSelection ariaLabels={LABELS} aspect={1} className="touch-none overflow-hidden rounded-[20px]" crop={crop} minWidth={80} onChange={(_, c) => setCrop(c)}>
                  <img ref={img} alt="" className="max-h-[46dvh]" src={src} onError={() => setBroken(true)} onLoad={({currentTarget: {width, height}}) => setCrop(centerCrop(makeAspectCrop(width > height ? {unit: "%", height: 80} : {unit: "%", width: 80}, 1, width, height), width, height))} />
                </ReactCrop>
                <p className="w-full text-[14px] leading-5 text-muted">拖動圓框選位置，拉角落改大小。</p>
              </>
            )}
            <Said error={work.error} />
          </Modal.Body>
          <Modal.Footer className="justify-between"><Button isDisabled={work.isBusy} variant="tertiary" onPress={onClose}>取消</Button><Button isDisabled={!crop || isBroken} isPending={work.isBusy} onPress={use}>使用</Button></Modal.Footer>
        </Modal.Dialog>
      </Modal.Container>
    </Modal.Backdrop>
  );
}
