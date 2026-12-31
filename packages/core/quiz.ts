export interface QuizQuestion {
  question: string
  options: string[]
  answer: number
  explanation?: string
  lessonTitle?: string
}

export function gradeQuiz(questions: QuizQuestion[], answers: number[]) {
  let correct = 0
  const wrong: (QuizQuestion & { userAnswer: number | undefined })[] = []
  questions.forEach((qq, i) => {
    if (answers[i] === qq.answer) correct++
    else wrong.push({ ...qq, userAnswer: answers[i] })
  })
  const total = questions.length
  return { correct, total, score: total ? (correct / total) * 100 : 0, wrong }
}
