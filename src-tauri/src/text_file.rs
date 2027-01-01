//! UTF-8 텍스트 파일 읽기/쓰기. BOM은 떼어내되, 있었는지를 기억한다.

use std::hash::{DefaultHasher, Hasher};
#[cfg(windows)]
use std::{
    fs::{self, File},
    io::{self, Write},
    path::{Path, PathBuf},
};

#[cfg(windows)]
use ::windows::{
    Win32::Storage::FileSystem::{
        REPLACEFILE_IGNORE_ACL_ERRORS, REPLACEFILE_IGNORE_MERGE_ERRORS, ReplaceFileW,
    },
    core::HSTRING,
};

const BOM: &[u8] = b"\xEF\xBB\xBF";

#[derive(Debug, PartialEq, serde::Serialize)]
pub struct TextFile {
    pub text: String,
    pub bom: bool,
    /// 파일 내용의 지문. 저장하기 전에 다른 곳에서 바뀌었는지 비교한다.
    pub version: String,
}

#[cfg(windows)]
pub fn read(path: &Path) -> Result<TextFile, String> {
    let bytes = std::fs::read(path).map_err(|e| format!("파일을 열 수 없습니다.\n{e}"))?;
    decode(&bytes)
}

/// 쓴 내용의 지문을 돌려준다.
#[cfg(windows)]
pub fn write(path: &Path, text: &str, bom: bool) -> Result<String, String> {
    let bytes = encode(text, bom);
    replace_contents(path, &bytes).map_err(|e| format!("파일을 저장할 수 없습니다.\n{e}"))?;
    Ok(fingerprint(&bytes))
}

/// 파일이 없거나 읽을 수 없으면 None
#[cfg(windows)]
pub fn version(path: &Path) -> Option<String> {
    fs::read(path).ok().map(|bytes| fingerprint(&bytes))
}

/// 수정 시각은 NAS처럼 시계가 다른 곳에서 믿을 수 없어서 내용으로 비교한다.
pub fn fingerprint(bytes: &[u8]) -> String {
    let mut hasher = DefaultHasher::new();
    hasher.write(bytes);
    format!("{:016x}", hasher.finish())
}

/// 옆에 임시 파일로 다 쓴 뒤 바꿔치기한다. 쓰다가 실패해도(디스크 가득 참, 연결 끊김) 원본은 그대로다.
#[cfg(windows)]
fn replace_contents(path: &Path, bytes: &[u8]) -> io::Result<()> {
    // 바로가기 링크(심볼릭 링크)면 링크가 아니라 진짜 파일을 바꾼다.
    let target = fs::canonicalize(path).unwrap_or_else(|_| path.to_owned());
    let temp = temp_path(&target);

    if let Err(error) = write_synced(&temp, bytes) {
        let _ = fs::remove_file(&temp);
        // 파일은 고칠 수 있지만 폴더에 새 파일은 못 만드는 곳이면 바로 쓸 수밖에 없다.
        return match error.kind() {
            io::ErrorKind::PermissionDenied => write_synced(&target, bytes),
            _ => Err(error),
        };
    }
    if !target.exists() {
        return fs::rename(&temp, &target);
    }
    // ReplaceFileW는 원본의 권한/속성/만든 날짜를 지켜준다.
    let replaced = unsafe {
        ReplaceFileW(
            &HSTRING::from(target.as_path()),
            &HSTRING::from(temp.as_path()),
            None,
            REPLACEFILE_IGNORE_MERGE_ERRORS | REPLACEFILE_IGNORE_ACL_ERRORS,
            None,
            None,
        )
    };
    if replaced.is_err() {
        // 다른 프로그램이 파일을 잡고 있으면 바꿔치기가 안 된다. 바로 쓰고, 실패하면 임시 파일을 남긴다.
        write_synced(&target, bytes).map_err(|error| {
            io::Error::other(format!(
                "{error}\n쓴 내용은 여기에 있습니다: {}",
                temp.display()
            ))
        })?;
        let _ = fs::remove_file(&temp);
    }
    Ok(())
}

#[cfg(windows)]
fn write_synced(path: &Path, bytes: &[u8]) -> io::Result<()> {
    let mut file = File::create(path)?;
    file.write_all(bytes)?;
    file.sync_all()
}

#[cfg(windows)]
fn temp_path(target: &Path) -> PathBuf {
    let name = target.file_name().unwrap_or_default().to_string_lossy();
    target.with_file_name(format!(".{name}.{}.tmp", std::process::id()))
}

/// 깨진 글자로 열면 저장할 때 원본이 망가지므로, UTF-8이 아니면 거부한다.
pub fn decode(bytes: &[u8]) -> Result<TextFile, String> {
    let (body, bom) = match bytes.strip_prefix(BOM) {
        Some(rest) => (rest, true),
        None => (bytes, false),
    };
    match std::str::from_utf8(body) {
        Ok(text) => Ok(TextFile {
            text: text.to_owned(),
            bom,
            version: fingerprint(bytes),
        }),
        Err(_) => Err(
            "UTF-8 문서가 아닙니다. 다른 인코딩(예: CP949)으로 저장된 파일은 열 수 없습니다."
                .into(),
        ),
    }
}

pub fn encode(text: &str, bom: bool) -> Vec<u8> {
    let prefix = if bom { BOM } else { &[] };
    [prefix, text.as_bytes()].concat()
}

#[cfg(all(test, windows))]
mod tests {
    use super::*;

    /// 테스트마다 따로 쓰는 빈 폴더. 끝나면 지운다.
    struct TempDir(PathBuf);

    impl TempDir {
        fn new(name: &str) -> Self {
            let dir =
                std::env::temp_dir().join(format!("bee-md-editor-{name}-{}", std::process::id()));
            fs::create_dir_all(&dir).unwrap();
            Self(dir)
        }

        fn file_names(&self) -> Vec<String> {
            fs::read_dir(&self.0)
                .unwrap()
                .map(|entry| entry.unwrap().file_name().to_string_lossy().into_owned())
                .collect()
        }
    }

    impl Drop for TempDir {
        fn drop(&mut self) {
            let _ = fs::remove_dir_all(&self.0);
        }
    }

    #[test]
    fn reads_plain_utf8() {
        let file = decode("# 제목".as_bytes()).unwrap();
        assert_eq!((file.text.as_str(), file.bom), ("# 제목", false));
    }

    #[test]
    fn strips_and_remembers_bom() {
        let file = decode(b"\xEF\xBB\xBF# a").unwrap();
        assert_eq!((file.text.as_str(), file.bom), ("# a", true));
    }

    #[test]
    fn rejects_cp949_instead_of_garbling_it() {
        let cp949_hangul = [0xC7, 0xD1, 0xB1, 0xDB];
        let error = decode(&cp949_hangul).unwrap_err();
        assert!(error.contains("UTF-8"), "{error}");
    }

    #[test]
    fn writes_bom_only_when_asked() {
        assert_eq!(encode("# a", true), b"\xEF\xBB\xBF# a");
        assert_eq!(encode("# a", false), b"# a");
    }

    #[test]
    fn round_trips_through_disk() {
        let dir = TempDir::new("한글 폴더");
        let path = dir.0.join("문서.md");
        for text in ["# 새 파일\r\n", "# 덮어쓴 파일\r\n"] {
            let written = write(&path, text, true).unwrap();
            let file = read(&path).unwrap();
            assert_eq!((file.text.as_str(), file.bom), (text, true));
            assert_eq!(file.version, written);
        }
        assert_eq!(dir.file_names(), ["문서.md"], "임시 파일이 남으면 안 된다");
    }

    #[test]
    fn version_follows_the_contents() {
        let dir = TempDir::new("version");
        let path = dir.0.join("a.md");
        assert_eq!(version(&path), None);
        let first = write(&path, "1", false).unwrap();
        assert_eq!(version(&path), Some(first.clone()));
        fs::write(&path, "2").unwrap();
        assert_ne!(version(&path), Some(first.clone()));
        fs::write(&path, "1").unwrap();
        assert_eq!(version(&path), Some(first));
    }

    #[test]
    fn a_file_held_by_another_program_is_never_lost() {
        use std::os::windows::fs::OpenOptionsExt;
        const FILE_SHARE_READ: u32 = 1;
        let dir = TempDir::new("locked");
        let path = dir.0.join("a.md");
        fs::write(&path, "원본").unwrap();

        let holder = File::options()
            .read(true)
            .share_mode(FILE_SHARE_READ)
            .open(&path)
            .unwrap();
        let error = write(&path, "새 글", false).unwrap_err();
        drop(holder);

        assert_eq!(fs::read_to_string(&path).unwrap(), "원본");
        let temp = temp_path(&fs::canonicalize(&path).unwrap());
        assert!(error.contains(&temp.display().to_string()), "{error}");
        assert_eq!(fs::read_to_string(&temp).unwrap(), "새 글");
    }

    #[test]
    fn reports_missing_file() {
        let error = read(Path::new("Z:/없는 폴더/a.md")).unwrap_err();
        assert!(error.starts_with("파일을 열 수 없습니다"), "{error}");
    }
}
