import { COLLECTION_TOTAL } from './collection.js';

function drawCover(context, source, sourceWidth, sourceHeight, width, height) {
  const scale = Math.max(width/sourceWidth,height/sourceHeight);
  const drawnWidth = sourceWidth*scale, drawnHeight = sourceHeight*scale;
  context.drawImage(source,(width-drawnWidth)/2,(height-drawnHeight)/2,drawnWidth,drawnHeight);
}

export function createPhotoExperience({ getProduct, getCollectionSize, openPreview, onError }) {
  let photo = null;

  async function capture() {
    const product = getProduct();
    const scene = document.querySelector('#ar-scene');
    const renderCanvas = scene?.canvas;
    const video = [...document.querySelectorAll('video')].find((item) => item.readyState >= 2 && item.videoWidth > 0);
    if (!product || !renderCanvas?.width || !video) {
      onError('相机画面或 3D 模型尚未就绪，请保持小卡在画面中后重试。');
      return null;
    }
    try {
      const canvas = document.createElement('canvas');
      canvas.width = 1080;
      canvas.height = 1440;
      const context = canvas.getContext('2d', { alpha:false });
      context.fillStyle = '#162638';
      context.fillRect(0,0,canvas.width,canvas.height);
      drawCover(context,video,video.videoWidth,video.videoHeight,canvas.width,canvas.height);
      drawCover(context,renderCanvas,renderCanvas.width,renderCanvas.height,canvas.width,canvas.height);

      context.fillStyle = 'rgba(22,38,56,.90)';
      context.fillRect(0,0,canvas.width,164);
      context.fillRect(0,canvas.height-242,canvas.width,242);
      context.strokeStyle = '#af915f';
      context.lineWidth = 5;
      context.strokeRect(28,28,canvas.width-56,canvas.height-56);
      context.fillStyle = '#af915f';
      context.font = '500 26px "Microsoft YaHei", "PingFang SC", sans-serif';
      context.fillText('TIGER & BIRD · AR KEEPSAKE',66,82);
      context.fillStyle = '#fce1b6';
      context.font = '700 48px "Microsoft YaHei", "PingFang SC", sans-serif';
      context.fillText('赣博寻珍',66,140);
      context.font = '700 54px "Microsoft YaHei", "PingFang SC", sans-serif';
      context.fillText(`${product.id} · ${product.name}`,66,canvas.height-142);
      context.fillStyle = '#f4f1e8';
      context.font = '400 28px "Microsoft YaHei", "PingFang SC", sans-serif';
      const date = new Intl.DateTimeFormat('zh-CN',{ year:'numeric',month:'long',day:'numeric' }).format(new Date());
      context.fillText(`${date} · 已收集 ${getCollectionSize()}／${COLLECTION_TOTAL}`,66,canvas.height-88);
      context.fillStyle = '#af915f';
      context.font = '400 22px "Microsoft YaHei", "PingFang SC", sans-serif';
      context.fillText('古老纹样，正在获得新的形态',66,canvas.height-48);

      const dataUrl = canvas.toDataURL('image/jpeg',.92);
      const blob = await new Promise((resolve) => canvas.toBlob(resolve,'image/jpeg',.92));
      if (!blob) throw new Error('图片编码失败');
      const fileName = `赣博寻珍_${product.id}_AR纪念卡.jpg`;
      photo = { dataUrl, blob, fileName, width:canvas.width, height:canvas.height };
      document.querySelector('#photo-preview-image').src = dataUrl;
      document.querySelector('#share-status').textContent = '图片仅在本机生成，可保存或调用系统分享。';
      openPreview();
      return photo;
    } catch (error) {
      onError(`纪念卡生成失败：${error.message || '浏览器无法读取当前画面'}。请重试。`);
      return null;
    }
  }

  function save() {
    if (!photo) { onError('请先拍摄一张纪念卡。'); return; }
    const anchor = document.createElement('a');
    anchor.download = photo.fileName;
    anchor.href = photo.dataUrl;
    anchor.hidden = true;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    document.querySelector('#share-status').textContent = '已请求保存图片；请在浏览器下载记录中查看。';
  }

  async function share() {
    if (!photo) { onError('请先拍摄一张纪念卡。'); return; }
    const status = document.querySelector('#share-status');
    try {
      const file = new File([photo.blob],photo.fileName,{ type:'image/jpeg' });
      if (!navigator.share || !navigator.canShare?.({ files:[file] })) {
        status.textContent = '当前浏览器不支持直接分享图片，请点击“保存图片”后分享。';
        return;
      }
      await navigator.share({ files:[file], title:'赣博寻珍 AR 纪念卡', text:'我在赣博寻珍里点亮了一件展品。' });
      status.textContent = '系统分享已完成。';
    } catch (error) {
      status.textContent = error?.name === 'AbortError'
        ? '已取消分享，纪念卡仍保留在本页。'
        : `分享未完成：${error?.message || '系统分享不可用'}。可改为保存图片。`;
    }
  }

  document.querySelector('#capture-photo').addEventListener('click', capture);
  document.querySelector('#save-photo').addEventListener('click', save);
  document.querySelector('#share-photo').addEventListener('click', share);

  return { capture, save, share, debug:() => ({ generated:Boolean(photo), width:photo?.width || null, height:photo?.height || null, bytes:photo?.blob.size || null, fileName:photo?.fileName || null }) };
}
