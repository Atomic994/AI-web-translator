import { useRef } from "react";
import { Camera, ImagePlus } from "lucide-react";
import { useTranslation } from "react-i18next";

export default function ImageFileButtons({ onFile }: { onFile: (file: File) => void }) {
  const { t } = useTranslation();
  const camera = useRef<HTMLInputElement>(null);
  const gallery = useRef<HTMLInputElement>(null);
  const inputs = [
    { key: "camera", label: t("v4.camera.take"), ref: camera, icon: Camera, capture: "environment" as const },
    { key: "gallery", label: t("v4.camera.gallery"), ref: gallery, icon: ImagePlus },
  ];
  return <div className="photo-import">
    {inputs.map(({ key, label, ref, icon: Icon, capture }) => <span key={key}>
      <input ref={ref} hidden type="file" accept="image/*" capture={capture} aria-label={label} onChange={event => {
        const file = event.currentTarget.files?.[0];
        if (!file) return;
        const other = key === "camera" ? gallery.current : camera.current;
        if (other) other.value = "";
        onFile(file);
      }} />
      <button type="button" onClick={() => {
        const input = ref.current;
        if (input) { input.value = ""; input.click(); }
      }}><Icon size={17} aria-hidden="true" />{label}</button>
    </span>)}
  </div>;
}
