//블로그/위키 스타일의 서식, 링크, 중간 이미지 업로드를 지원하는 공용 에디터 컴포넌트입니다.

import { useRef, useState } from 'react';
import { useEditor, EditorContent } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Image from '@tiptap/extension-image';
import Link from '@tiptap/extension-link';
import { uploadArchiveInlineImage } from '../api/archiveApi.js';

const BACKEND_ORIGIN = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000/api').replace(/\/api$/, '');

function ArchiveRichEditor({ initialContent = '', onChange }) {
  const fileInputRef = useRef(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState('');

  const editor = useEditor({
    extensions: [
      StarterKit,
      Image.configure({
        inline: false,
        allowBase64: false,
      }),
      Link.configure({
        openOnClick: false,
      }),
    ],
    content: initialContent,
    onUpdate: ({ editor: instance }) => {
      if (onChange) {
        onChange(instance.getHTML());
      }
    },
  });

  if (!editor) {
    return null;
  }

  const handleSetLink = () => {
    const previousUrl = editor.getAttributes('link').href || '';
    const url = window.prompt('삽입할 링크 URL을 입력하세요 (비우고 확인 시 링크 해제):', previousUrl);

    if (url === null) return;
    if (url.trim() === '') {
      editor.chain().focus().extendMarkRange('link').unsetLink().run();
      return;
    }

    editor.chain().focus().extendMarkRange('link').setLink({ href: url.trim(), target: '_blank' }).run();
  };

  const handleImageButtonClick = () => {
    setUploadError('');
    fileInputRef.current?.click();
  };

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setUploading(true);
    setUploadError('');
    try {
      const res = await uploadArchiveInlineImage(file);
      const imageUrl = `${BACKEND_ORIGIN}${res.data.data.imageUrl}`;
      editor.chain().focus().setImage({ src: imageUrl, alt: file.name }).run();
    } catch (err) {
      setUploadError(err.response?.data?.message || '본문 이미지 업로드 실패');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div>
      <div>
        <button type="button" onClick={() => editor.chain().focus().setParagraph().run()}>
          본문(P)
        </button>{' '}
        <button type="button" onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()}>
          제목1(H1)
        </button>{' '}
        <button type="button" onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}>
          제목2(H2)
        </button>{' '}
        <button type="button" onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}>
          제목3(H3)
        </button>{' '}
        <button type="button" onClick={() => editor.chain().focus().toggleBold().run()}>
          굵게(B)
        </button>{' '}
        <button type="button" onClick={() => editor.chain().focus().toggleItalic().run()}>
          기울임(I)
        </button>{' '}
        <button type="button" onClick={() => editor.chain().focus().toggleStrike().run()}>
          취소선
        </button>{' '}
        <button type="button" onClick={() => editor.chain().focus().toggleBulletList().run()}>
          목록
        </button>{' '}
        <button type="button" onClick={() => editor.chain().focus().toggleBlockquote().run()}>
          인용구
        </button>{' '}
        <button type="button" onClick={handleSetLink}>
          링크 삽입
        </button>{' '}
        <button type="button" onClick={handleImageButtonClick} disabled={uploading}>
          {uploading ? '업로드 중...' : '중간 그림 삽입'}
        </button>

        <input
          ref={fileInputRef}
          type="file"
          accept=".jpg,.jpeg,.png,.webp"
          hidden
          onChange={handleFileChange}
        />
      </div>

      {uploadError && <p><strong>[업로드 오류]</strong> {uploadError}</p>}

      <div style={{ border: '1px solid #999', padding: '8px', minHeight: '180px', marginTop: '4px' }}>
        <EditorContent editor={editor} />
      </div>
    </div>
  );
}

export default ArchiveRichEditor;
