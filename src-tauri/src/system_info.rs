//! 화면에서 알 수 없는 PC 정보: 설치된 글꼴, Windows 버전.

use ::windows::{
    Wdk::System::SystemServices::RtlGetVersion,
    Win32::{
        Graphics::DirectWrite::{
            DWRITE_FACTORY_TYPE_SHARED, DWriteCreateFactory, IDWriteFactory,
            IDWriteLocalizedStrings,
        },
        System::SystemInformation::OSVERSIONINFOW,
    },
    core::{BOOL, HSTRING, PCWSTR, Result},
};

#[derive(Debug, serde::Serialize)]
pub struct Font {
    /// CSS에 쓰는 이름. 예: Malgun Gothic
    pub name: String,
    /// Windows가 한국어로 보여주는 이름. 예: 맑은 고딕
    pub label: String,
}

pub fn installed_fonts() -> Result<Vec<Font>> {
    let mut fonts = Vec::new();
    unsafe {
        let factory: IDWriteFactory = DWriteCreateFactory(DWRITE_FACTORY_TYPE_SHARED)?;
        let mut collection = None;
        factory.GetSystemFontCollection(&mut collection, false)?;
        let Some(collection) = collection else {
            return Ok(fonts);
        };
        for index in 0..collection.GetFontFamilyCount() {
            let names = collection.GetFontFamily(index)?.GetFamilyNames()?;
            let name = match name_in(&names, "en-us")? {
                Some(name) => name,
                None => name_at(&names, 0)?,
            };
            let label = name_in(&names, "ko-kr")?.unwrap_or_else(|| name.clone());
            fonts.push(Font { name, label });
        }
    }
    fonts.sort_by_key(|font| font.label.to_lowercase());
    Ok(fonts)
}

unsafe fn name_in(names: &IDWriteLocalizedStrings, locale: &str) -> Result<Option<String>> {
    let (mut index, mut exists) = (0, BOOL(0));
    unsafe {
        let locale = HSTRING::from(locale);
        names.FindLocaleName(PCWSTR(locale.as_ptr()), &mut index, &mut exists)?;
        exists.as_bool().then(|| name_at(names, index)).transpose()
    }
}

unsafe fn name_at(names: &IDWriteLocalizedStrings, index: u32) -> Result<String> {
    unsafe {
        let length = names.GetStringLength(index)? as usize;
        let mut buffer = vec![0u16; length + 1]; // 끝의 NUL 자리까지
        names.GetString(index, &mut buffer)?;
        Ok(String::from_utf16_lossy(&buffer[..length]))
    }
}

/// 예: Windows 10.0.19045
pub fn os_version() -> String {
    let mut info = OSVERSIONINFOW {
        dwOSVersionInfoSize: size_of::<OSVERSIONINFOW>() as u32,
        ..Default::default()
    };
    // 문서에 실패하지 않는다고 나와 있다.
    let _ = unsafe { RtlGetVersion(&mut info) };
    format!(
        "Windows {}.{}.{}",
        info.dwMajorVersion, info.dwMinorVersion, info.dwBuildNumber
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn lists_fonts_by_both_names() {
        let fonts = installed_fonts().unwrap();
        let malgun = fonts.iter().find(|f| f.name == "Malgun Gothic").unwrap();
        assert_eq!(malgun.label, "맑은 고딕");
        assert!(fonts.iter().all(|f| !f.name.is_empty()));
    }

    #[test]
    fn reports_the_real_windows_build() {
        assert!(
            os_version().starts_with("Windows 10.0."),
            "{}",
            os_version()
        );
    }
}
