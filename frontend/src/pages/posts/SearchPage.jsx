//통합 검색

import { useState } from 'react';
import { Link } from 'react-router-dom';
import { searchAll } from '../../api/postApi.js';

function SearchPage() {
  const [keyword, setKeyword] = useState('');
  const [results, setResults] = useState({ posts: [], tags: [], members: [] });
  const [searched, setSearched] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  const handleSearch = async (e) => {
    e.preventDefault();
    setErrorMessage('');
    try {
      const res = await searchAll(keyword);
      setResults(res.data.data || { posts: [], tags: [], members: [] });
      setSearched(true);
    } catch (err) {
      setErrorMessage(err.response?.data?.message || '검색 실패');
    }
  };

  return (
    <div>
      <h2>[MYRSEA] SEARCH - 통합 검색 (게시물 · 태그 · 회원)</h2>

      <form onSubmit={handleSearch}>
        <input
          type="text"
          size="40"
          value={keyword}
          onChange={(e) => setKeyword(e.target.value)}
          placeholder="검색어 입력 (게시물, #태그, 아이디/닉네임)"
          required
        />{' '}
        <button type="submit">검색</button>
      </form>

      {errorMessage && <p><strong>[오류]</strong> {errorMessage}</p>}
      <hr />

      {searched && (
        <div>
          <h3>회원 검색 결과 ({results.members.length}명)</h3>
          {results.members.length === 0 ? <p>일치하는 회원이 없습니다.</p> : (
            <ul>
              {results.members.map((m) => (
                <li key={m.MEMBER_ID}>
                  <Link to={`/profile/${m.LOGIN_ID}`}>{m.USERNAME} (@{m.LOGIN_ID})</Link> — {m.BIO || ''}
                </li>
              ))}
            </ul>
          )}

          <h3>태그 검색 결과 ({results.tags.length}개)</h3>
          {results.tags.length === 0 ? <p>일치하는 태그가 없습니다.</p> : (
            <ul>
              {results.tags.map((t) => (
                <li key={t.TAG_ID}>#{t.TAG_NAME} (게시물 {t.POST_COUNT}개)</li>
              ))}
            </ul>
          )}

          <h3>게시물 검색 결과 ({results.posts.length}건)</h3>
          {results.posts.length === 0 ? <p>일치하는 게시물이 없습니다.</p> : (
            <ul>
              {results.posts.map((p) => (
                <li key={p.POST_ID}>
                  <Link to={`/posts/${p.POST_ID}`}>[{p.POST_TYPE}] {p.TITLE || `(제목 없음 #${p.POST_ID})`}</Link> — {p.USERNAME}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

export default SearchPage;
