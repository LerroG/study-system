import type { Subject, Course, Module, Lesson } from "../types";

export const subjects: Subject[] = [
  {
    id: "testSubject1",
    title: "testSubject1",
    priority: "high",
    isActive: true,
  },
  {
    id: "testSubject2",
    title: "TestSubject2",
    priority: "high",
    isActive: true,
  },
];

export const courses: Course[] = [
  {
    id: "testCourse1",
    subjectId: "testSubject1",
    title: "testCourse1",
  },
  {
    id: "testCourse2",
    subjectId: "testSubject2",
    title: "testCourse2",
  },
  {
    id: "testCourse3",
    subjectId: "testSubject2",
    title: "testCourse3",
  },
];

export const modules: Module[] = [
  {
    id: "testModule1",
    courseId: "testCourse1",
    title: "testModule1",
    order: 0,
  },
  {
    id: "testModule2",
    courseId: "testCourse1",
    title: "testModule2",
    order: 1,
  },
  {
    id: "testModule3",
    courseId: "testCourse2",
    title: "testModule3",
    order: 0,
  },
  {
    id: "testModule4",
    courseId: "testCourse2",
    title: "testModule4",
    order: 1,
  },
];

export const lessons: Lesson[] = [
  {
    id: "testLesson1",
    moduleId: "testModule1",
    title: "testLesson1",
    order: 0,
    status: "in_progress",
    estimatedMinutes: 30,
  },
  {
    id: "testLesson2",
    moduleId: "testModule1",
    title: "testLesson2",
    order: 1,
    status: "not_started",
    estimatedMinutes: 30,
  },
  {
    id: "testLesson3",
    moduleId: "testModule1",
    title: "testLesson3",
    order: 2,
    status: "not_started",
    estimatedMinutes: 30,
  },
  {
    id: "testLesson4",
    moduleId: "testModule1",
    title: "testLesson4",
    order: 3,
    status: "not_started",
    estimatedMinutes: 30,
  },
  {
    id: "testLesson5",
    moduleId: "testModule1",
    title: "testLesson5",
    order: 4,
    status: "not_started",
    estimatedMinutes: 30,
  },
  {
    id: "testLesson6",
    moduleId: "testModule1",
    title: "testLesson6",
    order: 5,
    status: "not_started",
    estimatedMinutes: 30,
  },
  {
    id: "testLesson7",
    moduleId: "testModule1",
    title: "testLesson7",
    order: 6,
    status: "not_started",
    estimatedMinutes: 30,
  },
  {
    id: "testLesson8",
    moduleId: "testModule1",
    title: "testLesson8",
    order: 7,
    status: "not_started",
    estimatedMinutes: 30,
  },
];
