// 인물 등록 및 목록 조회 테스트 화면입니다.

import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { fetchArchivePersons, createArchivePerson } from '../../api/archiveApi.js';
import ArchiveRichEditor from '../../components/ArchiveRichEditor.jsx';

function ArchivePersonsPage() {
  const [persons, setPersons] = useState([]);
  const [personName, setPersonName] = useState('');
  const [personNameOriginal, setPersonNameOriginal] = useState('');
  const [nationality, setNationality] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [personDescription, setPersonDescription] = useState('');

  const [statusMessage, setStatusMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');

  const loadPersons = () => {
    fetchArchivePersons()
      .then((res) => setPersons(res.data.data || []))
      .catch((err) => setErrorMessage(err.response?.data?.message || '인물 목록 조회 실패'));
  };

  useEffect(() => {
    loadPersons();
  }, []);

  const handleCreate = async (e) => {
    e.preventDefault();
    setErrorMessage('');
    setStatusMessage('');
    try {
      const res = await createArchivePerson({
        personName,
        personNameOriginal,
        nationality,
        birthDate: birthDate || null,
        personDescription,
      });
      setStatusMessage(`${res.data.message} (인물번호: ${res.data.data.personId})`);
      setPersonName('');
      setPersonNameOriginal('');
      setNationality('');
      setBirthDate('');
      setPersonDescription('');
      loadPersons();
    } catch (err) {
      setErrorMessage(err.response?.data?.message || '인물 등록 실패');
    }
  };

  return (
    <div>
      <h2>[MYЯSEA] 아카이브 인물 등록 및 목록 (리치 에디터 적용)</h2>

      {statusMessage && <p><strong>[안내]</strong> {statusMessage}</p>}
      {errorMessage && <p><strong>[오류]</strong> {errorMessage}</p>}

      <form onSubmit={handleCreate}>
        <div><label>인물 이름 (필수): </label><input type="text" value={personName} onChange={(e) => setPersonName(e.target.value)} required /></div>
        <div><label>원어 이름 (선택): </label><input type="text" value={personNameOriginal} onChange={(e) => setPersonNameOriginal(e.target.value)} /></div>
        <div><label>국적 (선택): </label><input type="text" value={nationality} onChange={(e) => setNationality(e.target.value)} /></div>
        <div><label>생년월일 (선택): </label><input type="date" value={birthDate} onChange={(e) => setBirthDate(e.target.value)} /></div>
        <div>
          <label>인물 상세 소개 (서식/그림/링크 자유 삽입): </label>
          <ArchiveRichEditor onChange={(html) => setPersonDescription(html)} />
        </div>
        <button type="submit">인물 등록</button>
      </form>

      <hr />

      <h3>등록된 인물 목록 ({persons.length}명)</h3>
      {persons.length === 0 ? (
        <p>등록된 인물이 없습니다.</p>
      ) : (
        <ul>
          {persons.map((p) => (
            <li key={p.PERSON_ID}>
              #{p.PERSON_ID}{' '}
              <Link to={`/archive/persons/${p.PERSON_ID}`}>
                <strong>{p.PERSON_NAME}</strong>
              </Link>{' '}
              {p.PERSON_NAME_ORIGINAL && `(${p.PERSON_NAME_ORIGINAL})`} | 국적: {p.NATIONALITY || '-'}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default ArchivePersonsPage;
