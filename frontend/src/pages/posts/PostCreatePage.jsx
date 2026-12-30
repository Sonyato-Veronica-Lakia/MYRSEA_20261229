//TEXT, IMAGE(최대 5장 파일 첨부), LINK 유형별 게시물 작성 및 태그(최대 3개)
//입력 후 실제 Oracle DB 저장을 테스트합니다.

import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { createPost } from '../../api/postApi.js';
import { fetchCategories } from '../../api/authApi.js';

function PostCreatePage() {
  const navigate = useNavigate();

  const [postType, setPostType] = useState('TEXT');
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [linkUrl, setLinkUrl] = useState('');
  const [linkTitle, setLinkTitle] = useState('');
  const [tagsInput, setTagsInput] = useState('');
  const [files, setFiles] = useState([]);

  const [categories, setCategories] = useState([]);
  const [selectedCategories, setSelectedCategories] = useState([]);
  const [errorMessage, setErrorMessage] = useState('');

  useEffect(() => {
    fetchCategories()
      .then((res) => setCategories(res.data.data || []))
      .catch(() => setCategories([]));
  }, []);

  const handleToggleCategory = (categoryId) => {
    setSelectedCategories((prev) => {
      if (prev.includes(categoryId)) return prev.filter((id) => id !== categoryId);
      if (prev.length >= 5) {
        setErrorMessage('카테고리는 최대 5개까지 선택할 수 있습니다.');
        return prev;
      }
      return [...prev, categoryId];
    });
  };

  const handleFileChange = (e) => {
    const selected = Array.from(e.target.files || []);
    if (selected.length > 5) {
      setErrorMessage('이미지는 최대 5장까지 선택할 수 있습니다.');
      return;
    }
    setFiles(selected);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMessage('');

    try {
      const formData = new FormData();
      formData.append('postType', postType);
      if (title.trim()) formData.append('title', title.trim());
      if (content.trim()) formData.append('content', content.trim());
      if (postType === 'LINK') {
        formData.append('linkUrl', linkUrl.trim());
        if (linkTitle.trim()) formData.append('linkTitle', linkTitle.trim());
      }

      if (selectedCategories.length > 0) {
        formData.append('categoryIds', JSON.stringify(selectedCategories));
      }

      const parsedTags = tagsInput
        .split(',')
        .map((t) => t.replace(/^#/, '').trim())
        .filter(Boolean);
      if (parsedTags.length > 0) {
        formData.append('tags', JSON.stringify(parsedTags));
      }

      for (const file of files) {
        formData.append('images', file);
      }

      const res = await createPost(formData);
      const newPostId = res.data.data.postId;
      navigate(`/posts/${newPostId}`);
    } catch (err) {
      setErrorMessage(err.response?.data?.message || '게시물 등록 실패');
    }
  };

  return (
    <div>
      <h2>[MYRSEA] 새 게시물 작성 (기능 테스트용 최소 UI)</h2>

      {errorMessage && <p><strong>[오류]</strong> {errorMessage}</p>}

      <form onSubmit={handleSubmit}>
        <div>
          <label>게시물 유형: </label>
          <select value={postType} onChange={(e) => setPostType(e.target.value)}>
            <option value="TEXT">TEXT (텍스트)</option>
            <option value="IMAGE">IMAGE (이미지)</option>
            <option value="LINK">LINK (링크)</option>
          </select>
        </div>

        <div>
          <label>제목 (선택): </label>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
        </div>

        <div>
          <label>본문 내용 ({postType === 'TEXT' ? '필수' : '선택'}): </label>
          <br />
          <textarea
            rows="5"
            cols="50"
            value={content}
            onChange={(e) => setContent(e.target.value)}
            required={postType === 'TEXT'}
          />
        </div>

        {postType === 'LINK' && (
          <div>
            <div>
              <label>링크 URL (필수): </label>
              <input
                type="url"
                value={linkUrl}
                onChange={(e) => setLinkUrl(e.target.value)}
                placeholder="https://example.com"
                required
              />
            </div>
            <div>
              <label>링크 제목 (선택): </label>
              <input
                type="text"
                value={linkTitle}
                onChange={(e) => setLinkTitle(e.target.value)}
              />
            </div>
          </div>
        )}

        <div>
          <label>이미지 첨부 (최대 5장, JPG/PNG/WEBP, 5MB 이하): </label>
          <input
            type="file"
            accept=".jpg,.jpeg,.png,.webp"
            multiple
            onChange={handleFileChange}
          />
          {files.length > 0 && <p>선택된 파일: {files.map((f) => f.name).join(', ')}</p>}
        </div>

        <div>
          <label>태그 (쉼표 구분, 최대 3개): </label>
          <input
            type="text"
            value={tagsInput}
            onChange={(e) => setTagsInput(e.target.value)}
            placeholder="예: 일상, 개발, 테스트"
          />
        </div>

        {categories.length > 0 && (
          <div>
            <p>카테고리 (최대 5개):</p>
            {categories.map((cat) => (
              <label key={cat.CATEGORY_ID}>
                <input
                  type="checkbox"
                  checked={selectedCategories.includes(cat.CATEGORY_ID)}
                  onChange={() => handleToggleCategory(cat.CATEGORY_ID)}
                />
                {cat.CATEGORY_NAME}{' '}
              </label>
            ))}
          </div>
        )}

        <div>
          <button type="submit">게시물 등록</button>
        </div>
      </form>
    </div>
  );
}

export default PostCreatePage;

