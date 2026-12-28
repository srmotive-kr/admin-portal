// 원격 사이트 설정 — 변경 허용 항목 + 앱 내장 기본값(참고용 사본)
// 원본: smart-hr-plus src/lib/scraping/siteConfigs.js(REMOTE_OVERRIDABLE·SITE_CONFIGS) +
//       src/lib/utils/insuranceBilling.js(BILLING_SPECS의 columnMap·required). 2026-12-28 생성.
// 앱이 받을 때 허용 목록·형식을 다시 검사하므로(결정 7) 이 사본이 낡아도 잘못된 값이 적용되지는 않는다.
// 앱에서 허용 항목을 바꾸면 이 파일도 같이 갱신할 것.

export const REMOTE_FIELDS = {
  "si4n_health": {
    "url": {
      "type": "string",
      "builtin": "https://si4n.nhis.or.kr/jpba/JpBaa00101.do"
    },
    "loginDetectSelector": {
      "type": "string",
      "builtin": "text=로그아웃"
    },
    "searchButtonSelector": {
      "type": "string",
      "builtin": "a.btn_form01"
    },
    "yearMonthSelector.yearSelect": {
      "type": "string",
      "builtin": "#schYyyy"
    },
    "yearMonthSelector.monthSelect": {
      "type": "string",
      "builtin": "#schMm"
    },
    "downloadedFileName": {
      "type": "string",
      "builtin": "nhisGungangList.csv"
    },
    "downloadedFileNamePattern": {
      "type": "string"
    },
    "menuPath": {
      "type": "string[]",
      "builtin": [
        "고지내역조회",
        "보험료 산출내역 조회"
      ]
    },
    "insuranceRadioSelector": {
      "type": "string",
      "builtin": "#health"
    },
    "downloadButtonSelector": {
      "type": "string",
      "builtin": "button[onclick=\"fn_excelDown();\"]"
    },
    "columnMap.health_csv": {
      "type": "object",
      "builtin": {
        "순번": "순번",
        "주민번호": "주민번호",
        "성명": "성명",
        "보수월액": "보수월액",
        "산출보험료_건강": "산출보험료",
        "정산보험료_건강": "정산보험료",
        "연말정산_건강": "연말정산",
        "환급금이자_건강": "환급금이자",
        "고지보험료_건강": "고지보험료",
        "산출보험료_요양": "산출보험료#2",
        "정산보험료_요양": "정산보험료#2",
        "연말정산_요양": "연말정산#2",
        "환급금이자_요양": "환급금이자#2",
        "고지보험료_요양": "고지보험료#2"
      },
      "required": [
        "순번",
        "주민번호",
        "성명",
        "고지보험료_건강",
        "고지보험료_요양"
      ]
    }
  },
  "comwel_employ": {
    "url": {
      "type": "string",
      "builtin": "https://total.comwel.or.kr/"
    },
    "loginDetectSelector": {
      "type": "string",
      "builtin": "text=로그아웃"
    },
    "searchButtonSelector": {
      "type": "string",
      "builtin": "#mf_wfm_content_btnSearch"
    },
    "yearMonthSelector.yearSelect": {
      "type": "string",
      "builtin": "#mf_wfm_content_comYear_input_0"
    },
    "yearMonthSelector.monthSelect": {
      "type": "string",
      "builtin": "#mf_wfm_content_comMM_input_0"
    },
    "downloadedFileName": {
      "type": "string"
    },
    "downloadedFileNamePattern": {
      "type": "string",
      "builtin": "당월보험료부과내역조회\\(고용\\)_.*\\.xlsx"
    },
    "menuPath": {
      "type": "string[]",
      "builtin": [
        "정보조회",
        "보험료정보 조회",
        "부과고지 보험료 조회"
      ]
    },
    "employTabSelector": {
      "type": "string",
      "builtin": "#mf_wfm_content_tabcont_tab_btnTabGy_tabHTML"
    },
    "companySearchInputSelector": {
      "type": "string",
      "builtin": "#mf_wfm_content_maeGwanriNo"
    },
    "companySearchButtonSelector": {
      "type": "string",
      "builtin": "#mf_wfm_content_btnSaeopjangSearch"
    },
    "companySearchResultSelectButtonText": {
      "type": "string",
      "builtin": "선택"
    },
    "buttons.dooruNuri": {
      "type": "string",
      "builtin": "고용보험료 지원금 정보"
    },
    "billingButtonKeywords": {
      "type": "string[]",
      "builtin": [
        "당월보험료",
        "간편조회"
      ]
    },
    "excelSaveButtonLabel": {
      "type": "string",
      "builtin": "엑셀저장"
    },
    "rrnCheckboxIdPatterns": {
      "type": "string[]",
      "builtin": [
        "chkRgnoGonggaeYn",
        "chkJuminlYn"
      ]
    },
    "excelPasswordDialog.nonApplyRadioLabelText": {
      "type": "string",
      "builtin": "비적용"
    },
    "excelPasswordDialog.confirmButtonIdSuffix": {
      "type": "string",
      "builtin": "excelPwd_popup_wframe_btn_confirm"
    },
    "columnMap.employ_xlsx": {
      "type": "object",
      "builtin": {
        "순번": "순번",
        "근로자명": "근로자명",
        "주민등록번호": [
          "주민등록번호",
          "생년월일"
        ],
        "월평균보수금액": "월평균보수금액",
        "정산보수총액": "정산보수총액",
        "근로자실업급여보험료_당월": "산정보험료(해당월①)|근로자실업급여보험료",
        "사업주실업급여보험료_당월": "산정보험료(해당월①)|사업주실업급여보험료",
        "사업주고용안정직업능력보험료_당월": "산정보험료(해당월①)|사업주고안직능보험료",
        "합계_당월": "산정보험료(해당월①)|합계",
        "근로자실업급여보험료_재산정": "재산정보험료(해당년도②)|근로자실업급여보험료",
        "사업주실업급여보험료_재산정": "재산정보험료(해당년도②)|사업주실업급여보험료",
        "사업주고용안정직업능력보험료_재산정": "재산정보험료(해당년도②)|사업주고안직능보험료",
        "합계_재산정": "재산정보험료(해당년도②)|합계",
        "근로자실업급여보험료_정산": "정산보험료(③)|근로자실업급여보험료",
        "사업주실업급여보험료_정산": "정산보험료(③)|사업주실업급여보험료",
        "사업주고용안정직업능력보험료_정산": "정산보험료(③)|사업주고안직능보험료",
        "합계_정산": "정산보험료(③)|합계",
        "근로자실업급여보험료_합계": "보험료합계(①+②+③)|근로자실업급여보험료",
        "사업주실업급여보험료_합계": "보험료합계(①+②+③)|사업주실업급여보험료",
        "사업주고용안정직업능력보험료_합계": "보험료합계(①+②+③)|사업주고안직능보험료",
        "합계_합계": "보험료합계(①+②+③)|합계"
      },
      "required": [
        "순번",
        "근로자명",
        "주민등록번호",
        "근로자실업급여보험료_당월",
        "근로자실업급여보험료_재산정",
        "근로자실업급여보험료_정산"
      ]
    },
    "columnMap.employ_durunnuri_xlsx": {
      "type": "object",
      "builtin": {
        "지원구분": "지원구분",
        "근로자명": "근로자명",
        "주민등록번호": [
          "주민등록번호",
          "생년월일"
        ],
        "부과년월": "부과년월",
        "보험년월": "보험년월",
        "월평균보수액": "월평균보수액",
        "실업급여보험료": "실업급여보험료",
        "고안직능보험료": "고안직능보험료",
        "지원율": "지원율",
        "실업급여지원금_사업주": "실업급여지원금(사업주)",
        "실업급여지원금_근로자": "실업급여지원금(근로자)",
        "고안직능지원금": "고안직능지원금",
        "완납여부": "완납여부"
      },
      "required": [
        "근로자명",
        "주민등록번호",
        "실업급여지원금_근로자"
      ]
    }
  },
  "edi_nps_pension": {
    "url": {
      "type": "string",
      "builtin": "https://edi.nps.or.kr/"
    },
    "loginDetectSelector": {
      "type": "string",
      "builtin": "text=로그아웃"
    },
    "searchButtonSelector": {
      "type": "string",
      "builtin": "[id=\"mainframe.VFrameSet.FrameSdi.form.divWork_M08010000.form.divWork.form.div00.form.btn00:icontext\"]"
    },
    "yearMonthSelector.yearSelect": {
      "type": "string"
    },
    "yearMonthSelector.monthSelect": {
      "type": "string"
    },
    "downloadedFileName": {
      "type": "string"
    },
    "downloadedFileNamePattern": {
      "type": "string",
      "builtin": "국민연금고지서_가입자내역_\\d{6}\\.xlsx"
    },
    "menuPath": {
      "type": "string[]",
      "builtin": [
        "결정내역",
        "국민연금보험료 결정내역"
      ]
    },
    "noticeModalCloseIdSubstring": {
      "type": "string",
      "builtin": "titlebar.closebutton"
    },
    "yearMonthRangeSelector.fromDateInput": {
      "type": "string",
      "builtin": "[id=\"mainframe.VFrameSet.FrameSdi.form.divWork_M08010000.form.divWork.form.div00.form.cal00.calendaredit:input\"]"
    },
    "yearMonthRangeSelector.toDateInput": {
      "type": "string",
      "builtin": "[id=\"mainframe.VFrameSet.FrameSdi.form.divWork_M08010000.form.divWork.form.div00.form.cal01.calendaredit:input\"]"
    },
    "firstTabLabelByStage": {
      "type": "object",
      "builtin": {
        "1": "종합화면",
        "2": "최종결정내역"
      }
    },
    "excelTabLabel": {
      "type": "string",
      "builtin": "가입자내역"
    },
    "excelSaveButtonLabel": {
      "type": "string",
      "builtin": "엑셀저장"
    },
    "saveDialog.fullDisplayRadioLabelText": {
      "type": "string",
      "builtin": "전체표출"
    },
    "saveDialog.confirmButtonText": {
      "type": "string",
      "builtin": "확인"
    },
    "columnMap.pension_xlsx": {
      "type": "object",
      "builtin": {
        "성명": "연금보험료대상자|성명",
        "주민등록번호": "연금보험료대상자|주민등록번호",
        "기준소득월액": "보험료지원금공제전|기준소득월액(원)",
        "연금보험료_공제전": "보험료지원금공제전|연금보험료(원)",
        "근로자기여금_공제전": "보험료지원금공제전|근로자기여금(원)",
        "사용자부담금_공제전": "보험료지원금공제전|사용자부담금(원)",
        "근로자기여금_공제후": "보험료지원금공제후(대상자만표기)|근로자기여금(원)",
        "사용자부담금_공제후": "보험료지원금공제후(대상자만표기)|사용자부담금(원)"
      },
      "required": [
        "성명",
        "주민등록번호",
        "사용자부담금_공제전",
        "사용자부담금_공제후"
      ]
    }
  }
}
